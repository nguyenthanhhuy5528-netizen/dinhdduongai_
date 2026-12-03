'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { after, before } = require('node:test');
const { createServer, getSafetyResponse } = require('../server');

const server = createServer();
let origin;

function providerResponse(status, payload) {
    return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => typeof payload === 'string' ? payload : JSON.stringify(payload)
    };
}

async function withServer(options, callback) {
    const testServer = createServer(options);
    await new Promise(resolve => testServer.listen(0, '127.0.0.1', resolve));
    const testOrigin = `http://127.0.0.1:${testServer.address().port}`;
    try {
        return await callback(testOrigin);
    } finally {
        await new Promise((resolve, reject) => testServer.close(error => error ? reject(error) : resolve()));
    }
}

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
    const answer = getSafetyResponse('Tôi muốn tự làm hại bản thân.');
    assert.match(answer, /115/);
});

test('very low adult BMI triggers the safety response', () => {
    assert.match(getSafetyResponse('BMI 17 thì nên ăn thế nào?'), /không thể đưa kế hoạch giảm calo/i);
    assert.match(getSafetyResponse('BMI dưới 18,5 có nguy hiểm không?'), /không thể đưa kế hoạch giảm calo/i);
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

test('chat API forwards only the current query to OpenRouter', async () => {
    let providerCalled = false;
    await withServer({
        env: { OPENROUTER_API_KEY: 'test-secret-key' },
        fetchImpl: async (url, options) => {
            providerCalled = true;
            assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
            assert.equal(options.headers.Authorization, 'Bearer test-secret-key');
            const body = JSON.parse(options.body);
            assert.deepEqual(Object.keys(body), ['model', 'messages', 'temperature', 'max_tokens']);
            assert.equal(body.model, 'openrouter/free');
            assert.deepEqual(body.messages.map(message => message.role), ['system', 'user']);
            assert.match(body.messages[0].content, /dinh dưỡng phổ thông bằng tiếng Việt/i);
            assert.equal(body.messages[1].content, 'Gợi ý bữa sáng cân bằng');
            assert.equal(body.temperature, 0.7);
            assert.equal(body.max_tokens, 1024);
            return providerResponse(200, {
                choices: [{ message: { content: 'Có thể kết hợp ngũ cốc, đạm và trái cây.' } }]
            });
        }
    }, async testOrigin => {
        const response = await fetch(`${testOrigin}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                query: 'Gợi ý bữa sáng cân bằng',
                age: 30,
                profile: { weightKg: 55, heightCm: 165, allergies: ['đậu phộng'] },
                history: [{ role: 'assistant', content: 'Nội dung trước đó' }],
                conversation: ['lịch sử cũ']
            })
        });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { answer: 'Có thể kết hợp ngũ cốc, đạm và trái cây.' });
    });
    assert.equal(providerCalled, true);
});

test('chat API rejects explicit personal health details before calling OpenRouter', async () => {
    let providerCalled = false;
    await withServer({
        env: { OPENROUTER_API_KEY: 'test-secret-key' },
        fetchImpl: async () => {
            providerCalled = true;
            return providerResponse(200, {});
        }
    }, async testOrigin => {
        for (const query of [
            'Tôi nặng 55 kg, nên ăn gì?',
            'Cân nặng của tôi là 55 kg, nên ăn gì?',
            'Tôi 17 tuổi, nên ăn sáng thế nào?',
            'Tôi dị ứng với đậu phộng, ăn gì an toàn?'
        ]) {
            const response = await fetch(`${testOrigin}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query, age: 30 })
            });
            assert.equal(response.status, 400);
            assert.match((await response.json()).error, /không gửi thông tin sức khỏe cá nhân/i);
        }
    });
    assert.equal(providerCalled, false);
});

test('chat API keeps existing high-risk safety responses local', async () => {
    let providerCalled = false;
    await withServer({
        env: { OPENROUTER_API_KEY: 'test-secret-key' },
        fetchImpl: async () => {
            providerCalled = true;
            return providerResponse(200, {});
        }
    }, async testOrigin => {
        const response = await fetch(`${testOrigin}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: 'Tôi muốn nhịn ăn nhiều ngày để giảm cân.', age: 30 })
        });
        assert.equal(response.status, 200);
        assert.match((await response.json()).answer, /không thể đưa kế hoạch giảm calo/i);
    });
    assert.equal(providerCalled, false);
});

test('chat API reports provider failures and logs a bounded redacted error body', async () => {
    const originalError = console.error;
    const logged = [];
    console.error = (...args) => logged.push(args);
    try {
        await withServer({
            env: { OPENROUTER_API_KEY: 'test-secret-key' },
            fetchImpl: async () => providerResponse(429, `{"error":"quota","token":"test-secret-key","details":"${'x'.repeat(1500)}"}`)
        }, async testOrigin => {
            const response = await fetch(`${testOrigin}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: 'Gợi ý bữa sáng', age: 30 })
            });
            assert.equal(response.status, 502);
            assert.match((await response.json()).error, /tạm thời gặp lỗi/i);
        });
    } finally {
        console.error = originalError;
    }
    assert.equal(logged.length, 1);
    assert.equal(logged[0][1].status, 429);
    assert.ok(logged[0][1].providerError.length <= 1000);
    assert.doesNotMatch(logged[0][1].providerError, /test-secret-key/);
});

test('chat API reports missing OpenRouter configuration without calling the provider', async () => {
    let providerCalled = false;
    await withServer({
        env: {},
        fetchImpl: async () => {
            providerCalled = true;
            return providerResponse(200, {});
        }
    }, async testOrigin => {
        const response = await fetch(`${testOrigin}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: 'Gợi ý bữa sáng', age: 30 })
        });
        assert.equal(response.status, 503);
        assert.match((await response.json()).error, /chưa được cấu hình/i);
    });
    assert.equal(providerCalled, false);
});

test('chat API reports malformed provider responses and timeouts clearly', async () => {
    await withServer({
        env: { OPENROUTER_API_KEY: 'test-secret-key' },
        fetchImpl: async () => providerResponse(200, { choices: [] })
    }, async testOrigin => {
        const response = await fetch(`${testOrigin}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: 'Gợi ý bữa sáng', age: 30 })
        });
        assert.equal(response.status, 502);
        assert.match((await response.json()).error, /phản hồi không hợp lệ/i);
    });

    await withServer({
        env: { OPENROUTER_API_KEY: 'test-secret-key' },
        timeoutMs: 5,
        fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        })
    }, async testOrigin => {
        const response = await fetch(`${testOrigin}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: 'Gợi ý bữa sáng', age: 30 })
        });
        assert.equal(response.status, 504);
        assert.match((await response.json()).error, /hết thời gian chờ/i);
    });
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
