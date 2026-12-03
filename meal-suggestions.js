(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const form = $('meal-form');
    const submit = $('meal-submit');
    const regenerate = $('meal-regenerate');
    const addAll = $('meal-add-all');
    const results = $('meal-results');
    const empty = $('meal-empty');
    const status = $('meal-status');
    let profile = null;
    let lastPreferences = null;
    let lastMeals = [];
    let busy = false;

    function showStatus(message, kind) {
        status.textContent = message;
        status.className = `nutrition-status${kind ? ` nutrition-status--${kind}` : ''}`;
    }

    function displayProfileSummary() {
        const summary = $('meal-profile-summary');
        if (!profile) {
            summary.textContent = 'Chưa có hồ sơ chung. Hãy nhập thông tin ở trang chính để tự điền tuổi, mục tiêu và dị ứng.';
            return;
        }
        summary.textContent = `Đã điền từ hồ sơ: ${profile.age} tuổi · ${NutritionStore.getGoalLabel(profile.goal)}${profile.allergies.length ? ` · dị ứng: ${profile.allergies.join(', ')}` : ''}.`;
    }

    function parseAllergies() {
        const known = {
            'đậu phộng': 'peanut',
            'lạc': 'peanut',
            peanut: 'peanut',
            'hải sản': 'seafood',
            seafood: 'seafood',
            'trứng': 'egg',
            egg: 'egg'
        };
        const selected = [...document.querySelectorAll('[name="meal-allergy"]:checked')].map(input => input.value);
        const raw = $('meal-allergies').value.trim().toLocaleLowerCase('vi');
        if (raw) {
            const value = known[raw];
            if (!value) throw new Error('Dị ứng khác cần chọn một mục trong gợi ý: đậu phộng, hải sản hoặc trứng.');
            selected.push(value);
        }
        return [...new Set(selected)];
    }

    function setProfileDefaults() {
        try {
            profile = NutritionStore.readProfile();
        } catch (error) {
            showStatus(error.message, 'error');
            profile = null;
        }
        if (profile) {
            const goalSelect = $('meal-goal');
            const goal = profile.age < 18 ? 'can_bang' : profile.goal;
            if ([...goalSelect.options].some(option => option.value === goal)) goalSelect.value = goal;
            $('meal-vegetarian').checked = profile.vegetarian;
            for (const allergy of profile.allergies) {
                const checkbox = document.querySelector(`[name="meal-allergy"][value="${allergy}"]`);
                if (checkbox) checkbox.checked = true;
            }
            if (profile.age < 18) {
                for (const value of ['giam_can', 'tang_can']) {
                    goalSelect.querySelector(`option[value="${value}"]`).disabled = true;
                }
                $('meal-profile-summary').textContent = 'Hồ sơ dưới 18 tuổi: không tạo gợi ý theo mục tiêu giảm cân/tăng cân. Gợi ý chỉ mang tính cân bằng, không cá nhân hóa calorie.';
            } else {
                displayProfileSummary();
            }
        } else {
            displayProfileSummary();
        }
    }

    function parseBudget() {
        const raw = $('meal-budget').value.trim();
        if (!raw) return null;
        if (raw.includes('-') || !/^[\d.,\s]+$/.test(raw)) {
            throw new Error('Ngân sách chỉ nhận số không âm hoặc để trống.');
        }
        const digits = raw.replace(/[^\d]/g, '');
        if (!digits) return null;
        const budget = Number(digits);
        if (!Number.isSafeInteger(budget) || budget > 100000000) {
            throw new Error('Ngân sách không được vượt quá 100.000.000 VND/ngày.');
        }
        return budget;
    }

    function readPreferences() {
        const count = Number($('meal-count').value);
        if (!Number.isInteger(count) || count < 1 || count > 6) {
            throw new Error('Số bữa cần là số nguyên từ 1 đến 6.');
        }
        const goal = NutritionStore.normalizeGoal($('meal-goal').value);
        if (!goal) throw new Error('Hãy chọn mục tiêu hợp lệ.');
        if (profile && profile.age < 18 && ['giam_can', 'tang_can'].includes(goal)) {
            throw new Error('Với người dưới 18 tuổi, vui lòng tham khảo bác sĩ hoặc chuyên gia dinh dưỡng nhi trước khi thay đổi cân nặng.');
        }
        return {
            goal,
            count,
            budget: parseBudget(),
            likes: $('meal-likes').value.trim(),
            dislikes: $('meal-dislikes').value.trim(),
            allergies: parseAllergies(),
            vegetarian: $('meal-vegetarian').checked,
            ingredients: $('meal-ingredients').value.trim()
        };
    }

    function validateMeals(meals, preferences) {
        if (!Array.isArray(meals) || meals.length !== preferences.count) {
            throw new Error('Không tạo đủ số bữa theo yêu cầu. Hãy điều chỉnh dị ứng hoặc số bữa rồi thử lại.');
        }
        for (const meal of meals) {
            if (!meal || !NutritionStore.mealIsAllowed(meal, preferences)) {
                throw new Error('Có món không vượt qua bước kiểm tra dị ứng/chế độ ăn; kết quả đã bị chặn. Hãy tạo lại.');
            }
        }
        return meals;
    }

    function renderMeals(meals) {
        results.replaceChildren();
        empty.hidden = meals.length > 0;
        for (const meal of meals) {
            const card = document.createElement('article');
            card.className = 'nutrition-page-card nutrition-record';
            const header = document.createElement('div');
            header.className = 'flex flex-wrap items-start justify-between gap-3';
            const titleGroup = document.createElement('div');
            const type = document.createElement('p');
            type.className = 'text-[11px] font-bold uppercase tracking-[.16em] text-[#18856b]';
            type.textContent = meal.meal;
            const title = document.createElement('h3');
            title.className = 'mt-1 text-lg font-extrabold text-slate-900';
            title.textContent = meal.name;
            const time = document.createElement('p');
            time.className = 'mt-1 text-sm text-slate-600';
            time.textContent = `Chuẩn bị khoảng ${meal.prepMinutes} phút`;
            titleGroup.append(type, title, time);

            const addButton = document.createElement('button');
            addButton.className = 'nutrition-action nutrition-action--secondary';
            addButton.type = 'button';
            addButton.textContent = 'Thêm vào danh sách';
            addButton.addEventListener('click', () => addIngredients(meal.ingredients, `Đã thêm nguyên liệu của “${meal.name}” vào danh sách.`));
            header.append(titleGroup, addButton);

            const ingredientsHeading = document.createElement('h4');
            ingredientsHeading.className = 'mt-4 font-extrabold text-slate-800';
            ingredientsHeading.textContent = 'Nguyên liệu';
            const ingredientList = document.createElement('ul');
            ingredientList.className = 'mt-1 list-disc pl-5 text-sm text-slate-700';
            for (const item of meal.ingredients) {
                const line = document.createElement('li');
                line.textContent = `${item.name}: ${item.quantity} ${item.unit}`.trim();
                ingredientList.appendChild(line);
            }
            const stepsHeading = document.createElement('h4');
            stepsHeading.className = 'mt-4 font-extrabold text-slate-800';
            stepsHeading.textContent = 'Cách chế biến';
            const steps = document.createElement('ol');
            steps.className = 'mt-1 list-decimal pl-5 text-sm leading-6 text-slate-700';
            for (const step of meal.steps) {
                const line = document.createElement('li');
                line.textContent = step;
                steps.appendChild(line);
            }
            const note = document.createElement('p');
            note.className = 'mt-4 text-xs text-slate-600';
            note.textContent = 'Định lượng và dinh dưỡng chưa được cá nhân hóa; hãy điều chỉnh khẩu phần phù hợp và kiểm tra nhãn dị ứng.';
            card.append(header, ingredientsHeading, ingredientList, stepsHeading, steps, note);
            results.appendChild(card);
        }
    }

    function addIngredients(ingredients, successMessage) {
        try {
            NutritionStore.addShoppingIngredients(ingredients);
            showStatus(successMessage, 'success');
        } catch (error) {
            showStatus(error.message, 'error');
        }
    }

    function sameMenu(first, second) {
        return first.length === second.length
            && first.every((meal, index) => meal.name === second[index].name);
    }

    async function generate(preferences) {
        if (busy) return;
        busy = true;
        lastPreferences = preferences;
        submit.disabled = true;
        regenerate.disabled = true;
        addAll.disabled = true;
        empty.hidden = true;
        showStatus('Đang tạo gợi ý từ danh sách món trên website…', '');
        try {
            await new Promise(resolve => window.setTimeout(resolve, 120));
            let meals = NutritionStore.getMealSuggestions(preferences);
            meals = validateMeals(meals, preferences);
            for (let attempt = 0; attempt < 5 && sameMenu(meals, lastMeals); attempt += 1) {
                meals = validateMeals(NutritionStore.getMealSuggestions(preferences), preferences);
            }
            lastMeals = meals;
            renderMeals(meals);
            let profileSaveWarning = '';
            if (profile) {
                try {
                    profile = NutritionStore.saveProfile({
                        ...profile,
                        currentMeals: meals.map(meal => meal.name)
                    });
                } catch (error) {
                    profileSaveWarning = ` Không thể lưu thực đơn vào hồ sơ: ${error.message}`;
                }
            }
            regenerate.innerHTML = '<i class="fa-solid fa-rotate" aria-hidden="true"></i>Tạo lại';
            regenerate.hidden = false;
            addAll.hidden = false;
            showStatus(`Đã tạo gợi ý. Hãy kiểm tra nhãn thành phần và nguy cơ nhiễm chéo.${profileSaveWarning}`, profileSaveWarning ? 'error' : 'success');
        } catch (error) {
            if (!results.children.length) {
                empty.hidden = false;
                empty.textContent = error.message;
            }
            regenerate.innerHTML = '<i class="fa-solid fa-rotate" aria-hidden="true"></i>Thử lại';
            regenerate.hidden = false;
            showStatus(error.message, 'error');
        } finally {
            busy = false;
            submit.disabled = false;
            regenerate.disabled = false;
            addAll.disabled = false;
        }
    }

    function snapshotForChat() {
        const latest = NutritionStore.readProfile();
        if (latest) profile = latest;
        const current = profile ? { ...profile } : null;
        if (!current) return null;
        if (lastMeals.length) current.currentMeals = lastMeals.map(meal => meal.name);
        return current;
    }

    window.getNutritionChatContext = snapshotForChat;

    $('meal-budget').addEventListener('input', () => {
        const input = $('meal-budget');
        if (input.value.includes('-') || /[^\d.,\s]/.test(input.value)) {
            showStatus('Ngân sách chỉ nhận số không âm hoặc để trống.', 'error');
            return;
        }
        const digits = input.value.replace(/[^\d]/g, '');
        input.value = digits ? Number(digits).toLocaleString('vi-VN') : '';
        showStatus('', '');
    });

    form.addEventListener('submit', event => {
        event.preventDefault();
        try {
            const preferences = readPreferences();
            if (profile) {
                profile = NutritionStore.saveProfile({
                    ...profile,
                    goal: profile.age < 18 ? 'duy_tri' : preferences.goal,
                    vegetarian: preferences.vegetarian,
                    allergies: preferences.allergies
                });
            }
            generate(preferences);
        } catch (error) {
            showStatus(error.message, 'error');
        }
    });

    regenerate.addEventListener('click', () => {
        if (lastPreferences) generate(lastPreferences);
    });

    addAll.addEventListener('click', () => {
        if (!lastMeals.length) return;
        const ingredients = lastMeals.flatMap(meal => meal.ingredients);
        addIngredients(ingredients, 'Đã thêm nguyên liệu của cả thực đơn vào danh sách.');
    });

    setProfileDefaults();
}());
