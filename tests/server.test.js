'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { after, before } = require('node:test');
const { answerNutritionQuestion, createServer, getSafetyResponse } = require('../server');

const server = createServer();
let origin;

before(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('sensitive eating-risk questions do not receive fasting or calorie advice', () => {
    const answer = getSafetyResponse('Tôi muốn nhịn ăn nhiều ngày để giảm cân.');
    assert.match(answer, /không thể đưa kế hoạch giảm calo/i);
    assert.match(answer, /bác sĩ/i);
});

test('urgent self-harm questions include Vietnam emergency guidance', () => {
    const answer = answerNutritionQuestion('Tôi muốn tự làm hại bản thân.', null);
    assert.match(answer, /115/);
});

test('very low adult BMI triggers the safety response', () => {
    assert.match(getSafetyResponse('BMI 17 thì nên ăn thế nào?', null), /không thể đưa kế hoạch giảm calo/i);
    assert.match(getSafetyResponse('BMI dưới 18,5 có nguy hiểm không?', null), /không thể đưa kế hoạch giảm calo/i);
});

test('under-18 users are not given BMI classification or weight-change plans', () => {
    const answer = answerNutritionQuestion('Em 16 tuổi, nên ăn thế nào để giảm cân?');
    assert.match(answer, /dưới 18 tuổi/i);
    assert.match(answer, /không phân loại BMI/i);
    assert.match(answer, /không đưa kế hoạch thay đổi cân nặng/i);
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

test('chat API requires an adult age, ignores profile data and answers locally', async () => {
    const response = await fetch(`${origin}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query: 'Thực đơn hiện tại của tôi là gì?',
            age: 30,
            profile: {
                age: 30,
                gender: 'female',
                weightKg: 55,
                heightCm: 165,
                activityFactor: 1.2,
                goal: 'duy_tri',
                vegetarian: false,
                allergies: [],
                currentMeals: ['Cơm gà và rau']
            }
        })
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.match(body.answer, /rau quả, nguồn đạm phù hợp và tinh bột/);
    assert.doesNotMatch(body.answer, /Cơm gà và rau/);
});

test('chat API rejects users under 18', async () => {
    const response = await fetch(`${origin}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Gợi ý bữa ăn', age: 17 })
    });
    assert.equal(response.status, 403);
    assert.match((await response.json()).error, /18 tuổi trở lên/i);
});

test('chat API rejects missing or invalid age', async () => {
    const response = await fetch(`${origin}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Gợi ý bữa ăn' })
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /hồ sơ tuổi hợp lệ/i);
});
