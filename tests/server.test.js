'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { after, before } = require('node:test');
const { answerNutritionQuestion, createServer, getSafetyResponse, validateProfile } = require('../server');

const server = createServer();
let origin;

before(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

const adultProfile = {
    age: 30,
    gender: 'female',
    weightKg: 55,
    heightCm: 165,
    activityFactor: 1.2,
    goal: 'duy_tri',
    vegetarian: false,
    allergies: [],
    currentMeals: ['Cơm gà và rau']
};

test('sensitive eating-risk questions do not receive fasting or calorie advice', () => {
    const answer = getSafetyResponse('Tôi muốn nhịn ăn nhiều ngày để giảm cân.', adultProfile);
    assert.match(answer, /không thể đưa kế hoạch giảm calo/i);
    assert.match(answer, /bác sĩ/i);
});

test('urgent self-harm questions include Vietnam emergency guidance', () => {
    const answer = answerNutritionQuestion('Tôi muốn tự làm hại bản thân.', null);
    assert.match(answer, /115/);
});

test('very low adult BMI triggers the safety response', () => {
    const lowWeightProfile = { ...adultProfile, weightKg: 40, heightCm: 170 };
    assert.match(getSafetyResponse('Tôi nên ăn thế nào?', lowWeightProfile), /không thể đưa kế hoạch giảm calo/i);
    assert.match(getSafetyResponse('BMI 17 thì nên ăn thế nào?', null), /không thể đưa kế hoạch giảm calo/i);
    assert.match(getSafetyResponse('BMI dưới 18,5 có nguy hiểm không?', null), /không thể đưa kế hoạch giảm calo/i);
});

test('under-18 users are not given BMI classification or weight-change plans', () => {
    const childProfile = { ...adultProfile, age: 16, goal: 'duy_tri' };
    const answer = answerNutritionQuestion('Tôi nên làm gì?', childProfile);
    assert.match(answer, /dưới 18 tuổi/i);
    assert.match(answer, /không phân loại BMI/i);
    assert.doesNotMatch(answer, /giảm calo/i);
});

test('invalid consented profile data is rejected', () => {
    assert.throws(() => validateProfile({ ...adultProfile, age: 5 }), /không hợp lệ/i);
    assert.throws(() => validateProfile({ ...adultProfile, vegetarian: 'false' }), /không hợp lệ/i);
});

test('health endpoint and root page are served', async () => {
    const health = await fetch(`${origin}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const home = await fetch(`${origin}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /<title>Gợi ý thực đơn ăn kiêng/);
});

test('legacy home URL redirects permanently to the canonical root', async () => {
    const response = await fetch(`${origin}/diet-planner%20(2).html`, { redirect: 'manual' });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), '/');
});

test('chat API uses the latest explicitly supplied profile snapshot', async () => {
    const response = await fetch(`${origin}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query: 'Thực đơn hiện tại của tôi là gì?',
            profile: { ...adultProfile, currentMeals: ['Cơm gà và rau'] }
        })
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.match(body.answer, /Cơm gà và rau/);
});
