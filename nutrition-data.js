(function () {
    'use strict';

    const healthKey = 'nutrition-health-records-v1';
    const shoppingKey = 'nutrition-shopping-list-v1';
    const categories = new Set(['vegetables', 'meat', 'dairy', 'seasoning', 'other']);

    function readList(key, label) {
        let raw;
        try {
            raw = localStorage.getItem(key);
        } catch (_) {
            throw new Error('Trình duyệt đang chặn bộ nhớ cục bộ. Hãy bật quyền lưu dữ liệu cho trang.');
        }
        if (raw === null) return [];
        try {
            const value = JSON.parse(raw);
            if (!Array.isArray(value)) throw new Error();
            return value;
        } catch (_) {
            throw new Error(`Dữ liệu ${label} đã lưu không hợp lệ; hãy sao lưu hoặc xóa dữ liệu trang trước khi tiếp tục.`);
        }
    }

    function writeList(key, items) {
        try {
            localStorage.setItem(key, JSON.stringify(items));
        } catch (_) {
            throw new Error('Không thể lưu dữ liệu. Hãy kiểm tra dung lượng hoặc quyền lưu của trình duyệt.');
        }
    }

    function makeId() {
        return typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    function readHealthRecords() {
        const records = readList(healthKey, 'theo dõi sức khỏe');
        if (records.some(record => !record || typeof record.date !== 'string')) {
            throw new Error('Dữ liệu theo dõi sức khỏe đã lưu không hợp lệ; không thể hiển thị lịch sử.');
        }
        return records;
    }

    function writeHealthRecords(records) {
        writeList(healthKey, records);
    }

    function readShoppingItems() {
        const items = readList(shoppingKey, 'danh sách đi chợ');
        if (items.some(item => !item || typeof item.id !== 'string' || typeof item.name !== 'string'
            || typeof item.quantity !== 'number' || typeof item.unit !== 'string'
            || typeof item.purchased !== 'boolean')) {
            throw new Error('Dữ liệu danh sách đi chợ đã lưu không hợp lệ; không thể hiển thị danh sách.');
        }
        return items.map(item => ({
            ...item,
            category: categories.has(item.category) ? item.category : 'other'
        }));
    }

    function writeShoppingItems(items) {
        writeList(shoppingKey, items);
    }

    function addShoppingIngredients(ingredients) {
        const items = readShoppingItems();
        for (const ingredient of ingredients) {
            const name = ingredient.name.trim();
            const unit = ingredient.unit.trim();
            const quantity = Number(ingredient.quantity);
            if (!name || name.length > 100 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
                throw new Error('AI trả về nguyên liệu không hợp lệ; danh sách chưa được cập nhật.');
            }
            const category = categories.has(ingredient.category) ? ingredient.category : 'other';
            const existing = items.find(item =>
                item.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi')
                && item.unit.toLocaleLowerCase('vi') === unit.toLocaleLowerCase('vi')
                && item.category === category);
            if (existing) {
                existing.quantity = Math.round((existing.quantity + quantity) * 100) / 100;
                existing.purchased = false;
            } else {
                items.push({
                    id: makeId(),
                    name,
                    quantity,
                    unit,
                    category,
                    purchased: false
                });
            }
        }
        writeShoppingItems(items);
        return items;
    }

    window.NutritionStore = Object.freeze({
        makeId,
        readHealthRecords,
        writeHealthRecords,
        readShoppingItems,
        writeShoppingItems,
        addShoppingIngredients
    });
}());
