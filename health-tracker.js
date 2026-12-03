(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const form = $('health-form');
    const history = $('health-history');
    const historyEmpty = $('health-empty');
    const chart = $('health-chart');
    const chartEmpty = $('health-chart-empty');
    const formError = $('health-form-error');
    let records = [];
    let profile = null;
    let editingDate = '';
    let storageReady = true;

    function localDateString(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function showStatus(message, kind) {
        const status = $('health-status');
        status.textContent = message;
        status.className = `nutrition-status${kind ? ` nutrition-status--${kind}` : ''}`;
    }

    function bmiFor(record) {
        const age = Number.isInteger(record.age) ? record.age : profile && profile.age;
        const height = Number.isFinite(record.heightCm) ? record.heightCm : profile && profile.heightCm;
        if (age === null || age === undefined || age < 18 || record.weightKg === null || !height) return null;
        return record.weightKg / ((height / 100) ** 2);
    }

    function selectedActivity() {
        const selected = document.querySelector('input[name="health-activity"]:checked');
        return selected ? selected.value : '';
    }

    function updateActivityInputs() {
        const hasActivity = Boolean(selectedActivity());
        $('health-minutes').disabled = !hasActivity;
        $('health-minutes').required = hasActivity;
        if (!hasActivity) $('health-minutes').value = '';
    }

    function renderProfileSummary() {
        const summary = $('health-profile-summary');
        summary.replaceChildren();
        if (!profile) {
            summary.append('Chưa có hồ sơ chiều cao. ');
            const link = document.createElement('a');
            link.href = '/';
            link.textContent = 'Nhập hồ sơ trước';
            link.className = 'font-bold text-emerald-700 underline';
            summary.appendChild(link);
            return;
        }
        summary.textContent = `Chiều cao lấy từ hồ sơ: ${profile.heightCm} cm · Tuổi: ${profile.age}.`;
    }

    function optionalNumber(id, label, min, max, integer) {
        const raw = $(id).value.trim();
        if (!raw) return null;
        const value = Number(raw);
        if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
            throw new Error(`${label} cần nằm trong khoảng ${min}–${max}${integer ? ' và là số nguyên' : ''}.`);
        }
        return value;
    }

    function formatValue(value, unit) {
        return value === null || value === undefined ? 'Chưa ghi' : `${value} ${unit}`;
    }

    function renderChart() {
        const points = records
            .filter(record => Number.isFinite(record.weightKg))
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(-7);
        chart.replaceChildren();
        chartEmpty.hidden = points.length > 0;
        if (!points.length) return;

        const min = Math.min(...points.map(point => point.weightKg));
        const max = Math.max(...points.map(point => point.weightKg));
        for (const point of points) {
            const column = document.createElement('div');
            column.className = 'nutrition-chart__item';
            const bar = document.createElement('div');
            const height = 35 + ((point.weightKg - min) / (max - min || 1)) * 85;
            bar.className = 'nutrition-chart__bar';
            bar.style.height = `${height}px`;
            bar.setAttribute('aria-label', `${point.weightKg} kg`);
            const value = document.createElement('strong');
            value.textContent = `${point.weightKg} kg`;
            const date = document.createElement('span');
            date.textContent = point.date.slice(5);
            column.append(bar, value, date);
            chart.appendChild(column);
        }
    }

    function renderHistory() {
        history.replaceChildren();
        const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
        historyEmpty.hidden = sorted.length > 0;
        for (const record of sorted) {
            const card = document.createElement('article');
            card.className = 'nutrition-page-card nutrition-record';
            const title = document.createElement('h3');
            title.className = 'font-extrabold text-slate-900';
            title.textContent = record.date;
            const details = document.createElement('p');
            details.className = 'mt-2 text-sm leading-6 text-slate-600';
            const bmi = bmiFor(record);
            const age = Number.isInteger(record.age) ? record.age : profile && profile.age;
            const lines = [
                `Cân nặng: ${formatValue(record.weightKg, 'kg')}`,
                `Chiều cao từ hồ sơ: ${formatValue(record.heightCm, 'cm')}`,
                `BMI tham khảo: ${age !== null && age < 18 ? 'Không phân loại dưới 18 tuổi' : bmi === null ? 'Thiếu hồ sơ hoặc dữ liệu' : bmi.toFixed(1)}`,
                `Nước: ${formatValue(record.waterLiters, 'lít')}`,
                `Ngủ: ${formatValue(record.sleepHours, 'giờ')}`,
                `Vận động: ${record.activity ? `${record.activity} · ${formatValue(record.activityMinutes, 'phút')}` : 'Chưa ghi'}`,
                `Ghi chú: ${record.notes || 'Không có'}`
            ];
            details.textContent = lines.join(' · ');
            const actions = document.createElement('div');
            actions.className = 'mt-3 flex gap-2';
            const edit = document.createElement('button');
            edit.className = 'nutrition-action nutrition-action--secondary';
            edit.type = 'button';
            edit.textContent = 'Sửa';
            edit.addEventListener('click', () => beginEdit(record));
            const remove = document.createElement('button');
            remove.className = 'nutrition-action';
            remove.type = 'button';
            remove.textContent = 'Xóa';
            remove.addEventListener('click', () => deleteRecord(record.date));
            actions.append(edit, remove);
            card.append(title, details, actions);
            history.appendChild(card);
        }
        $('health-summary').textContent = sorted.length
            ? `${sorted.length} ngày đã ghi · ${sorted.filter(record => record.weightKg !== null).length} lần ghi cân nặng`
            : 'Chưa có dữ liệu';
        renderChart();
    }

    function refreshRecords() {
        try {
            records = NutritionStore.readHealthRecords();
            storageReady = true;
            showStatus('', '');
            renderHistory();
        } catch (error) {
            storageReady = false;
            $('health-summary').textContent = 'Không thể đọc dữ liệu';
            chart.replaceChildren();
            history.replaceChildren();
            historyEmpty.hidden = true;
            chartEmpty.hidden = true;
            showStatus(error.message, 'error');
            form.querySelector('button[type="submit"]').disabled = true;
        }
    }

    function updateBmiPreview() {
        const weight = Number($('health-weight').value);
        const preview = $('health-bmi-preview');
        if (!profile) {
            preview.textContent = 'Chưa có hồ sơ chiều cao. Hãy nhập hồ sơ trước để tính BMI tham khảo.';
            return;
        }
        if (profile.age < 18) {
            preview.textContent = 'Người dưới 18 tuổi không được phân loại BMI bằng công cụ này; hãy tham khảo bác sĩ hoặc chuyên gia dinh dưỡng nhi.';
            return;
        }
        if (!(weight > 0)) {
            preview.textContent = 'Nhập cân nặng hợp lệ; chiều cao sẽ lấy từ hồ sơ để tính BMI tham khảo.';
            return;
        }
        if (!Number.isFinite(weight) || weight < 2 || weight > 400
            || !Number.isFinite(profile.heightCm) || profile.heightCm < 50 || profile.heightCm > 250) {
            preview.textContent = 'Hãy nhập cân nặng 2–400 kg và kiểm tra chiều cao trong hồ sơ (50–250 cm).';
            return;
        }
        const bmi = weight / ((profile.heightCm / 100) ** 2);
        preview.textContent = Number.isFinite(bmi) ? `BMI tham khảo: ${bmi.toFixed(1)} · Không dùng để chẩn đoán bệnh.` : 'Không thể tính BMI với dữ liệu này.';
    }

    function clearForm() {
        form.reset();
        $('health-date').value = localDateString(new Date());
        editingDate = '';
        formError.textContent = '';
        $('health-cancel-edit').hidden = true;
        updateActivityInputs();
        updateBmiPreview();
    }

    function beginEdit(record) {
        editingDate = record.date;
        $('health-date').value = record.date;
        $('health-weight').value = record.weightKg ?? '';
        $('health-water').value = record.waterLiters ?? '';
        $('health-sleep').value = record.sleepHours ?? '';
        const activityOption = [...document.querySelectorAll('input[name="health-activity"]')]
            .find(option => option.value === (record.activity || ''));
        if (activityOption) activityOption.checked = true;
        $('health-minutes').value = record.activityMinutes ?? '';
        updateActivityInputs();
        $('health-notes').value = record.notes || '';
        $('health-cancel-edit').hidden = false;
        formError.textContent = '';
        updateBmiPreview();
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function deleteRecord(date) {
        if (!window.confirm(`Xóa bản ghi ngày ${date}?`)) return;
        try {
            const nextRecords = records.filter(record => record.date !== date);
            NutritionStore.writeHealthRecords(nextRecords);
            records = nextRecords;
            if (editingDate === date) clearForm();
            renderHistory();
            showStatus('Đã xóa bản ghi.', 'success');
        } catch (error) {
            showStatus(error.message, 'error');
        }
    }

    $('health-weight').addEventListener('input', updateBmiPreview);
    document.querySelectorAll('input[name="health-activity"]').forEach(radio =>
        radio.addEventListener('change', updateActivityInputs));

    form.addEventListener('submit', event => {
        event.preventDefault();
        formError.textContent = '';
        if (!storageReady) {
            formError.textContent = 'Không thể lưu khi dữ liệu cũ chưa đọc được.';
            return;
        }
        try {
            const date = $('health-date').value;
            const parsedDate = new Date(`${date}T00:00:00`);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || localDateString(parsedDate) !== date) {
                throw new Error('Hãy chọn ngày hợp lệ.');
            }
            const weightKg = optionalNumber('health-weight', 'Cân nặng', 2, 400, false);
            const waterLiters = optionalNumber('health-water', 'Lượng nước', 0, 15, false);
            const sleepHours = optionalNumber('health-sleep', 'Thời lượng ngủ', 0, 24, false);
            const activity = selectedActivity();
            const activityMinutes = activity
                ? optionalNumber('health-minutes', 'Số phút vận động', 1, 600, true)
                : null;
            if (activity && activityMinutes === null) throw new Error('Khi chọn hoạt động, hãy nhập số phút từ 1 đến 600.');
            if (!activity && $('health-minutes').value.trim()) {
                throw new Error('Chọn một loại hoạt động trước khi nhập số phút.');
            }

            const record = {
                date,
                age: profile ? profile.age : null,
                weightKg,
                heightCm: profile ? profile.heightCm : null,
                waterLiters,
                sleepHours,
                activity,
                activityMinutes,
                notes: $('health-notes').value.trim()
            };
            const index = records.findIndex(item => item.date === date);
            const nextRecords = [...records];
            if (index >= 0 && editingDate !== date
                && !window.confirm(`Đã có bản ghi ngày ${date}. Ghi đè bản ghi hiện tại?`)) return;
            if (index >= 0) nextRecords[index] = record;
            else nextRecords.push(record);
            NutritionStore.writeHealthRecords(nextRecords);
            records = nextRecords;
            renderHistory();
            clearForm();
            showStatus('Đã lưu bản ghi trên trình duyệt này.', 'success');
        } catch (error) {
            formError.textContent = error.message;
        }
    });

    $('health-cancel-edit').addEventListener('click', clearForm);
    $('health-clear-all').addEventListener('click', () => {
        if (!records.length || !window.confirm('Xóa toàn bộ lịch sử sức khỏe đã lưu trên trình duyệt này?')) return;
        try {
            NutritionStore.writeHealthRecords([]);
            records = [];
            clearForm();
            renderHistory();
            showStatus('Đã xóa toàn bộ lịch sử.', 'success');
        } catch (error) {
            showStatus(error.message, 'error');
        }
    });
    $('health-date').value = localDateString(new Date());
    try {
        profile = NutritionStore.readProfile();
    } catch (error) {
        showStatus(error.message, 'error');
    }
    renderProfileSummary();
    updateActivityInputs();
    refreshRecords();
    updateBmiPreview();
}());
