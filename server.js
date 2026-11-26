'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const requestTimeoutMs = 25000;
const maxBodyBytes = 32 * 1024;
const rateLimitWindowMs = 60 * 1000;
const maxChatRequestsPerWindow = 20;
const chatRequestCounts = new Map();
const staticFiles = new Map([
    ['diet-planner (2).html', 'text/html; charset=utf-8'],
    ['health-tracker.html', 'text/html; charset=utf-8'],
    ['meal-suggestions.html', 'text/html; charset=utf-8'],
    ['shopping-list.html', 'text/html; charset=utf-8'],
    ['shared.css', 'text/css; charset=utf-8'],
    ['shared.js', 'text/javascript; charset=utf-8'],
    ['nutrition-data.js', 'text/javascript; charset=utf-8'],
    ['health-tracker.js', 'text/javascript; charset=utf-8'],
    ['meal-suggestions.js', 'text/javascript; charset=utf-8'],
    ['shopping-list.js', 'text/javascript; charset=utf-8'],
    ['food-doodle.svg', 'image/svg+xml']
]);

function sendJson(response, statusCode, body) {
    response.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
    });
    response.end(JSON.stringify(body));
}

function isChatRateLimited(request) {
    const forwardedFor = request.headers['x-forwarded-for'];
    const clientAddress = typeof forwardedFor === 'string' && forwardedFor.trim()
        ? forwardedFor.split(',').pop().trim()
        : request.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = chatRequestCounts.get(clientAddress);

    if (!entry || now - entry.startedAt >= rateLimitWindowMs) {
        chatRequestCounts.set(clientAddress, { startedAt: now, count: 1 });
    } else if (entry.count >= maxChatRequestsPerWindow) {
        return true;
    } else {
        entry.count += 1;
    }

    if (chatRequestCounts.size > 10000) {
        for (const [address, count] of chatRequestCounts) {
            if (now - count.startedAt >= rateLimitWindowMs) chatRequestCounts.delete(address);
        }
        while (chatRequestCounts.size > 10000) {
            chatRequestCounts.delete(chatRequestCounts.keys().next().value);
        }
    }
    return false;
}

async function readJsonBody(request) {
    let size = 0;
    const chunks = [];
    for await (const chunk of request) {
        size += chunk.length;
        if (size > maxBodyBytes) {
            const error = new Error('Nội dung gửi tới trợ lý vượt quá giới hạn.');
            error.statusCode = 413;
            throw error;
        }
        chunks.push(chunk);
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        const error = new Error('Nội dung yêu cầu không phải JSON hợp lệ.');
        error.statusCode = 400;
        throw error;
    }
}

function getHistory(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 4) {
        throw Object.assign(new Error('Lịch sử hội thoại không hợp lệ.'), { statusCode: 400 });
    }

    return value.map(message => {
        if (!message || !['user', 'assistant'].includes(message.role)
            || typeof message.content !== 'string' || !message.content.trim()
            || message.content.length > 4000) {
            throw Object.assign(new Error('Lịch sử hội thoại không hợp lệ.'), { statusCode: 400 });
        }
        return { role: message.role, content: message.content };
    });
}

async function handleChat(request, response) {
    if (request.method !== 'POST') {
        response.setHeader('Allow', 'POST');
        return sendJson(response, 405, { error: 'Phương thức không được hỗ trợ.' });
    }
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
        return sendJson(response, 415, { error: 'Yêu cầu cần có Content-Type application/json.' });
    }
    if (isChatRateLimited(request)) {
        return sendJson(response, 429, { error: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau một phút.' });
    }
    if (!process.env.OPENAI_API_KEY) {
        return sendJson(response, 503, { error: 'Máy chủ chưa được cấu hình OPENAI_API_KEY.' });
    }

    try {
        const payload = await readJsonBody(request);
        if (!payload || typeof payload.query !== 'string' || !payload.query.trim() || payload.query.length > 10000) {
            return sendJson(response, 400, { error: 'Câu hỏi cần có nội dung và không vượt quá 10.000 ký tự.' });
        }

        const history = getHistory(payload.history);
        const messages = [
            {
                role: 'system',
                content: 'Bạn là trợ lý dinh dưỡng phổ thông. Trả lời bằng tiếng Việt, hữu ích và rõ ràng. Không chẩn đoán bệnh hoặc thay thế tư vấn y tế; nêu rõ khi thông tin chỉ là ước tính.'
            },
            ...history,
            { role: 'user', content: payload.query.trim() }
        ];
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

        let upstream;
        let result;
        try {
            upstream = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ model, messages, max_completion_tokens: 3000 }),
                signal: controller.signal
            });
            result = await upstream.json().catch(() => null);
        } catch (error) {
            if (error.name === 'AbortError') {
                console.error('OpenAI request timed out.');
                return sendJson(response, 504, { error: 'Hết thời gian chờ phản hồi từ OpenAI.' });
            }
            console.error('OpenAI connection failed:', error.message);
            return sendJson(response, 502, { error: 'Không thể kết nối tới dịch vụ AI. Vui lòng thử lại sau.' });
        } finally {
            clearTimeout(timeout);
        }

        if (!upstream.ok) {
            console.error(`OpenAI API returned HTTP ${upstream.status}.`);
            if (upstream.status === 401 || upstream.status === 403) {
                return sendJson(response, 502, { error: 'Máy chủ AI chưa được cấu hình API key hợp lệ.' });
            }
            if (upstream.status === 429) {
                return sendJson(response, 429, { error: 'Dịch vụ AI đang quá tải hoặc đã hết hạn mức. Vui lòng thử lại sau.' });
            }
            if (upstream.status >= 500) {
                return sendJson(response, 503, { error: 'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.' });
            }
            return sendJson(response, 502, { error: 'Dịch vụ AI không xử lý được yêu cầu.' });
        }

        const answer = result && result.choices && result.choices[0]
            && result.choices[0].message && result.choices[0].message.content;
        if (typeof answer !== 'string' || !answer.trim()) {
            return sendJson(response, 502, { error: 'Dịch vụ AI trả về nội dung không hợp lệ.' });
        }
        return sendJson(response, 200, { answer: answer.trim() });
    } catch (error) {
        if (!error.statusCode) console.error('Unexpected AI route error:', error.message);
        return sendJson(response, error.statusCode || 500, {
            error: error.statusCode ? error.message : 'Máy chủ không thể hoàn tất yêu cầu AI.'
        });
    }
}

const server = http.createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('X-Frame-Options', 'DENY');

    let pathname;
    try {
        pathname = decodeURIComponent(new URL(request.url, 'http://service.invalid').pathname).replace(/^\/+/, '');
    } catch {
        return sendJson(response, 400, { error: 'Đường dẫn không hợp lệ.' });
    }

    if (pathname === 'api/chat') return handleChat(request, response);
    if (pathname === 'healthz' && request.method === 'GET') {
        return sendJson(response, 200, { status: 'ok' });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.setHeader('Allow', 'GET, HEAD');
        return sendJson(response, 405, { error: 'Phương thức không được hỗ trợ.' });
    }

    const filename = pathname || 'diet-planner (2).html';
    const contentType = staticFiles.get(filename);
    if (!contentType) return sendJson(response, 404, { error: 'Không tìm thấy trang hoặc tài nguyên.' });

    const filePath = path.join(__dirname, filename);
    fs.readFile(filePath, (error, contents) => {
        if (error) return sendJson(response, 404, { error: 'Không tìm thấy tệp trang web.' });
        response.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
            'Content-Length': contents.length
        });
        response.end(request.method === 'HEAD' ? undefined : contents);
    });
});

server.listen(port, host, () => {
    console.log(`Nutrition website listening on ${host}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close(() => process.exit(0)));
}
