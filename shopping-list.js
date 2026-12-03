(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const form = $('shopping-form');
    const groups = $('shopping-groups');
    const empty = $('shopping-empty');
    const status = $('shopping-status');
    const categoryLabels = {
        vegetables: 'Rau củ',
        fruit: 'Trái cây',
        grains: 'Ngũ cốc - tinh bột',
        'plant-protein': 'Đạm (đậu, trứng)',
        meat: 'Đạm (thịt, cá)',
        dairy: 'Sữa',
        seasoning: 'Gia vị',
        other: 'Khác'
    };
    let items = [];
    let storageReady = true;

    function showStatus(message, kind) {
        status.textContent = message;
        status.className = `nutrition-status mt-3${kind ? ` nutrition-status--${kind}` : ''}`;
    }

    function save(nextItems) {
        NutritionStore.writeShoppingItems(nextItems);
        items = nextItems;
        render();
    }

    function updateCounts() {
        const purchased = items.filter(item => item.purchased).length;
        $('shopping-count').textContent = `${items.length} món · ${purchased} đã mua`;
    }

    function render() {
        groups.replaceChildren();
        empty.hidden = items.length > 0;
        updateCounts();
        for (const category of Object.keys(categoryLabels)) {
            const categoryItems = items.filter(item => item.category === category);
            if (!categoryItems.length) continue;

            const section = document.createElement('section');
            const heading = document.createElement('h3');
            heading.className = 'nutrition-category-heading';
            heading.textContent = `${categoryLabels[category]} (${categoryItems.length})`;
            const list = document.createElement('div');
            list.className = 'space-y-2';

            for (const item of categoryItems) {
                const row = document.createElement('article');
                row.className = 'flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 p-3';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = item.purchased;
                checkbox.setAttribute('aria-label', `Đánh dấu ${item.name} đã mua`);
                checkbox.addEventListener('change', () => {
                    try {
                        const nextItems = items.map(current => current.id === item.id
                            ? { ...current, purchased: checkbox.checked }
                            : current);
                        save(nextItems);
                        showStatus('', '');
                    } catch (error) {
                        render();
                        showStatus(error.message, 'error');
                    }
                });
                const name = document.createElement('span');
                name.className = `min-w-[7rem] flex-1 font-semibold text-slate-800${item.purchased ? ' line-through opacity-60' : ''}`;
                name.textContent = item.name;
                const quantity = document.createElement('input');
                quantity.className = 'nutrition-field w-24';
                quantity.type = 'number';
                quantity.min = '0.01';
                quantity.max = '10000';
                quantity.step = '0.1';
                quantity.value = String(item.quantity);
                quantity.setAttribute('aria-label', `Số lượng ${item.name}`);
                quantity.addEventListener('change', () => {
                    const value = Number(quantity.value);
                    if (!Number.isFinite(value) || value <= 0 || value > 10000) {
                        showStatus('Số lượng cần lớn hơn 0 và không vượt quá 10.000.', 'error');
                        render();
                        return;
                    }
                    try {
                        const nextItems = items.map(current => current.id === item.id
                            ? { ...current, quantity: value }
                            : current);
                        save(nextItems);
                        showStatus('Đã cập nhật số lượng.', 'success');
                    } catch (error) {
                        render();
                        showStatus(error.message, 'error');
                    }
                });
                const unit = document.createElement('span');
                unit.className = 'w-12 text-sm text-slate-500';
                unit.textContent = item.unit;
                const remove = document.createElement('button');
                remove.className = 'nutrition-action nutrition-action--secondary';
                remove.type = 'button';
                remove.setAttribute('aria-label', `Xóa ${item.name}`);
                remove.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
                remove.addEventListener('click', () => {
                    try {
                        save(items.filter(current => current.id !== item.id));
                        showStatus('Đã xóa nguyên liệu.', 'success');
                    } catch (error) {
                        showStatus(error.message, 'error');
                    }
                });
                row.append(checkbox, name, quantity, unit, remove);
                list.appendChild(row);
            }
            section.append(heading, list);
            groups.appendChild(section);
        }
    }

    function refresh() {
        try {
            items = NutritionStore.readShoppingItems();
            storageReady = true;
            render();
        } catch (error) {
            storageReady = false;
            groups.replaceChildren();
            empty.hidden = true;
            $('shopping-count').textContent = 'Không thể đọc dữ liệu';
            showStatus(error.message, 'error');
            form.querySelector('button[type="submit"]').disabled = true;
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        if (!storageReady) {
            showStatus('Không thể thay đổi danh sách khi dữ liệu cũ chưa đọc được.', 'error');
            return;
        }
        const name = $('shopping-name').value.trim();
        const quantity = Number($('shopping-quantity').value);
        const unit = $('shopping-unit').value.trim();
        const category = $('shopping-category').value;
        if (!name || name.length > 100) {
            showStatus('Tên nguyên liệu cần có từ 1 đến 100 ký tự.', 'error');
            return;
        }
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
            showStatus('Số lượng cần lớn hơn 0 và không vượt quá 10.000.', 'error');
            return;
        }
        if (!unit || unit.length > 20) {
            showStatus('Hãy nhập đơn vị từ 1 đến 20 ký tự (g, kg, ml, l, quả, gói, hộp, muỗng...).', 'error');
            return;
        }
        try {
            items = NutritionStore.addShoppingIngredients([{
                name,
                quantity,
                unit,
                category: Object.prototype.hasOwnProperty.call(categoryLabels, category) ? category : 'other'
            }]);
            render();
            form.reset();
            showStatus('Đã thêm nguyên liệu; số lượng được cộng dồn nếu tên và đơn vị đã có.', 'success');
        } catch (error) {
            showStatus(error.message, 'error');
        }
    });

    refresh();
}());
