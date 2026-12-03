'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const configSource = fs.readFileSync(path.join(__dirname, '..', 'nutrition-config.js'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '..', 'nutrition-data.js'), 'utf8');

function createStore() {
    const values = new Map();
    const sandbox = {
        window: {},
        localStorage: {
            getItem: key => values.has(key) ? values.get(key) : null,
            setItem: (key, value) => values.set(key, String(value)),
            removeItem: key => values.delete(key)
        },
        crypto: { randomUUID: () => `test-${Math.random()}` },
        Date,
        Math
    };
    vm.runInNewContext(configSource, sandbox);
    vm.runInNewContext(source, sandbox);
    return { store: sandbox.window.NutritionStore, values };
}

test('profiles normalize goals and never keep a weight-change goal under 18', () => {
    const { store } = createStore();
    const profile = store.saveProfile({
        age: 16,
        gender: 'female',
        weightKg: 52,
        heightCm: 160,
        activityFactor: 1.2,
        goal: 'giam_can',
        vegetarian: false,
        allergies: []
    });

    assert.equal(profile.goal, 'duy_tri');
    assert.equal(store.readProfile().goal, 'duy_tri');
    assert.deepEqual(JSON.parse(JSON.stringify(store.goalLabels)), {
        giam_can: 'Giảm cân',
        duy_tri: 'Duy trì',
        tang_can: 'Tăng cân',
        can_bang: 'Cân bằng',
        du_chat: 'Đủ chất'
    });
    assert.throws(() => store.saveProfile({
        age: 81,
        gender: 'female',
        weightKg: 52,
        heightCm: 160,
        activityFactor: 1.2,
        goal: 'duy_tri',
        vegetarian: false,
        allergies: []
    }), /không hợp lệ/i);
});

test('meal filters block allergens and animal products across names and steps', () => {
    const { store } = createStore();
    const restrictions = { vegetarian: true, allergies: ['peanut', 'seafood', 'egg'] };
    assert.equal(store.mealIsAllowed({
        name: 'Cơm rau',
        ingredients: [{ name: 'Rau củ' }],
        steps: ['Nêm nước mắm vừa phải']
    }, restrictions), false);
    assert.equal(store.mealIsAllowed({
        name: 'Cháo yến mạch',
        ingredients: [{ name: 'Táo' }, { name: 'Yến mạch' }],
        steps: ['Nấu chín']
    }, restrictions), true);
});

test('meal suggestions honor combined restrictions and requested count', () => {
    const { store } = createStore();
    const preferences = {
        count: 6,
        vegetarian: true,
        allergies: ['peanut', 'seafood', 'egg'],
        dislikes: ''
    };
    const meals = store.getMealSuggestions(preferences);

    assert.equal(meals.length, 6);
    assert.ok(meals.every(meal => store.mealIsAllowed(meal, preferences)));
});

test('shopping items merge names case-insensitively only when units match', () => {
    const { store } = createStore();
    store.addShoppingIngredients([
        { name: 'Táo', quantity: 2, unit: 'quả', category: 'fruit' },
        { name: 'TÁO', quantity: 3, unit: 'quả', category: 'other' },
        { name: 'Táo', quantity: 1, unit: 'kg', category: 'fruit' }
    ]);

    const items = store.readShoppingItems();
    assert.equal(items.length, 2);
    assert.equal(items.find(item => item.unit === 'quả').quantity, 5);
    assert.equal(items.find(item => item.unit === 'kg').quantity, 1);
});
