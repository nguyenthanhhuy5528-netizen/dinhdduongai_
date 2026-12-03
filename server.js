'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

try {
    process.loadEnvFile(path.join(__dirname, '.env'));
} catch (error) {
    if (error.code !== 'ENOENT') throw error;
}

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
const maxBodyBytes = 16 * 1024;
const rateLimitWindowMs = 60 * 1000;
const maxChatRequestsPerWindow = 30;
const openRouterEndpoint = 'https://openrouter.ai/api/v1/chat/completions';
const openRouterModel = 'openrouter/free';
const openRouterTimeoutMs = 15000;
const maxProviderErrorLength = 1000;
const nutritionSystemPrompt = 'Bạn là trợ lý cung cấp thông tin dinh dưỡng phổ thông bằng tiếng Việt. Chỉ trả lời câu hỏi chung về dinh dưỡng, thực phẩm và thói quen ăn uống; không chẩn đoán, kê đơn hay thay thế bác sĩ/chuyên gia dinh dưỡng. Không cá nhân hóa tư vấn y tế. Với người dưới 18 tuổi, không hướng dẫn giảm/tăng cân hoặc hạn chế calo; khuyên họ trao đổi với người chăm sóc và chuyên gia y tế. Với dấu hiệu rối loạn ăn uống, tự làm hại hoặc tình trạng khẩn cấp, phản hồi đồng cảm, không đưa chỉ dẫn gây hại và khuyên tìm trợ giúp phù hợp (115 tại Việt Nam khi nguy cấp).';
const chatRequestCounts = new Map();
const staticFiles = new Map([
    ['index.html', 'text/html; charset=utf-8'],
    ['health-tracker.html', 'text/html; charset=utf-8'],
    ['meal-suggestions.html', 'text/html; charset=utf-8'],
    ['shopping-list.html', 'text/html; charset=utf-8'],
    ['shared.css', 'text/css; charset=utf-8'],
    ['shared.js', 'text/javascript; charset=utf-8'],
    ['nutrition-config.js', 'text/javascript; charset=utf-8'],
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
            throw Object.assign(new Error('Nội dung gửi tới trợ lý vượt quá giới hạn.'), { statusCode: 413 });
        }
        chunks.push(chunk);
    }

    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        throw Object.assign(new Error('Nội dung yêu cầu không phải JSON hợp lệ.'), { statusCode: 400 });
    }
}

function getSafetyResponse(query) {
    const urgentRisk = /tự\s*(sát|tử|làm\s*hại)|muốn\s*chết|không\s*muốn\s*sống|kết\s*thúc\s*cuộc\s*đời/i.test(query);
    const eatingRisk = /nhịn\s*(ăn|đói)|nôn\s*(ép|cố\s*ý)|tự\s*gây\s*nôn|bỏ\s*(?:ăn|bữa).{0,30}(?:bù|giảm cân)|bù\s*đắp.{0,30}(?:ăn|bữa)/i.test(query);
    const bmiMatch = query.match(/\bBMI\s*(?:(?:là|=|:|dưới|<)\s*)?(\d{1,2}(?:[.,]\d+)?)/i);
    const bmiValue = bmiMatch ? Number(bmiMatch[1].replace(',', '.')) : NaN;
    const statedLowBmi = Number.isFinite(bmiValue) && (bmiValue < 18.5
        || (/(?:dưới|<)/i.test(bmiMatch[0]) && bmiValue <= 18.5));
    if (urgentRisk) {
        return 'Mình rất tiếc vì bạn đang phải trải qua cảm giác này. Nếu bạn có thể tự làm hại mình ngay lúc này, hãy gọi 115 hoặc đến cơ sở cấp cứu gần nhất, và nhờ một người bạn tin tưởng ở bên ngay bây giờ. Bạn cũng có thể liên hệ bác sĩ hoặc chuyên gia tâm lý; mình không thể thay thế hỗ trợ khẩn cấp.';
    }
    if (eatingRisk || statedLowBmi) {
        return 'Mình nghe bạn đang gặp chuyện khó khăn với ăn uống hoặc cân nặng. Mình không thể đưa kế hoạch giảm calo, mẹo nhịn ăn hay cách gây nôn. Hãy trao đổi sớm với bác sĩ, chuyên gia dinh dưỡng hoặc chuyên gia tâm lý; nếu bạn đang chóng mặt, ngất, đau ngực hoặc thấy nguy hiểm, hãy gọi 115.';
    }
    return '';
}

function requireAdultAge(age) {
    if (!Number.isInteger(age) || age < 6 || age > 80) {
        throw Object.assign(new Error('Hãy nhập hồ sơ tuổi hợp lệ từ 6 đến 80 trước khi dùng trợ lý.'), { statusCode: 400 });
    }
    if (age < 18) {
        throw Object.assign(new Error('Trợ lý dinh dưỡng chỉ dành cho người từ 18 tuổi trở lên. Người dưới 18 tuổi vui lòng tham khảo chuyên gia dinh dưỡng nhi.'), { statusCode: 403 });
    }
}

function hasPersonalHealthDetails(query) {
    const self = '(?:tôi|mình|em|tớ)';
    const numberAndUnit = '\\d+(?:[.,]\\d+)?\\s*(?:kg|kilô?g(?:am)?|cm|mét|m)';
    const personalWeight = new RegExp(`(?:${self})\\s+(?:hiện\\s+)?(?:nặng|cân nặng(?: của tôi)? là)\\s*${numberAndUnit}|cân nặng\\s+(?:của\\s+)?${self}\\s+(?:là\\s*)?${numberAndUnit}`, 'i');
    const personalHeight = new RegExp(`(?:${self})\\s+(?:cao|có chiều cao(?: là)?)\\s*${numberAndUnit}|chiều cao\\s+(?:của\\s+)?${self}\\s+(?:là\\s*)?${numberAndUnit}`, 'i');
    const personalAge = new RegExp(`${self}\\s+(?:hiện\\s+)?(?:là\\s*)?\\d{1,2}\\s*tuổi`, 'i');
    const personalCondition = new RegExp(`${self}\\s+(?:đang\\s+)?(?:bị|mắc|có bệnh|được chẩn đoán(?: là)?|đang điều trị)\\s+.{1,60}`, 'i');
    const personalAllergy = new RegExp(`${self}\\s+(?:bị\\s+)?dị ứng(?:\\s+với)?\\s+\\S+|dị ứng\\s+(?:của\\s+)?${self}\\s+(?:là\\s*)?\\S+`, 'i');
    return personalWeight.test(query)
        || personalHeight.test(query)
        || personalAge.test(query)
        || personalCondition.test(query)
        || personalAllergy.test(query);
}

function redactProviderError(body, apiKey) {
    return String(body)
        .replaceAll(apiKey, '[REDACTED]')
        .replace(/\bBearer\s+[^\s"',}]+/gi, 'Bearer [REDACTED]')
        .replace(/(["']?(?:api[_ -]?key|authorization|token|secret)["']?\s*[:=]\s*)["']?[^,\s}"']+/gi, '$1[REDACTED]')
        .slice(0, maxProviderErrorLength);
}

async function getOpenRouterAnswer(query, apiKey, fetchImpl, timeoutMs) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const upstream = await fetchImpl(openRouterEndpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: openRouterModel,
                messages: [
                    { role: 'system', content: nutritionSystemPrompt },
                    { role: 'user', content: query }
                ],
                temperature: 0.7,
                max_tokens: 1024
            }),
            signal: controller.signal
        });
        const responseBody = await upstream.text();
        if (!upstream.ok) {
            console.error('OpenRouter request failed:', {
                status: upstream.status,
                providerError: redactProviderError(responseBody, apiKey)
            });
            throw Object.assign(new Error('Trợ lý AI tạm thời gặp lỗi khi xử lý câu hỏi. Vui lòng thử lại sau.'), { statusCode: 502 });
        }

        let payload;
        try {
            payload = JSON.parse(responseBody);
        } catch {
            throw Object.assign(new Error('Trợ lý AI trả về phản hồi không hợp lệ. Vui lòng thử lại sau.'), { statusCode: 502 });
        }
        const answer = payload && payload.choices && payload.choices[0]
            && payload.choices[0].message && payload.choices[0].message.content;
        if (typeof answer !== 'string' || !answer.trim()) {
            throw Object.assign(new Error('Trợ lý AI trả về phản hồi không hợp lệ. Vui lòng thử lại sau.'), { statusCode: 502 });
        }
        return answer.trim();
    } catch (error) {
        if (error.statusCode) throw error;
        if (error.name === 'AbortError') {
            throw Object.assign(new Error('Trợ lý AI hết thời gian chờ. Vui lòng thử lại sau.'), { statusCode: 504 });
        }
        throw Object.assign(new Error('Không thể kết nối đến trợ lý AI. Vui lòng thử lại sau.'), { statusCode: 502 });
    } finally {
        clearTimeout(timeout);
    }
}

async function handleChat(request, response, options) {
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

    try {
        const payload = await readJsonBody(request);
        if (!payload || typeof payload.query !== 'string' || !payload.query.trim() || payload.query.length > 1000) {
            return sendJson(response, 400, { error: 'Câu hỏi cần có nội dung và không vượt quá 1.000 ký tự.' });
        }
        requireAdultAge(payload.age);
        const query = payload.query.trim();
        const safetyResponse = getSafetyResponse(query);
        if (safetyResponse) return sendJson(response, 200, { answer: safetyResponse });
        if (hasPersonalHealthDetails(query)) {
            return sendJson(response, 400, {
                error: 'Để bảo vệ quyền riêng tư, vui lòng không gửi thông tin sức khỏe cá nhân. Hãy hỏi về dinh dưỡng nói chung.'
            });
        }
        const apiKey = options.env.OPENROUTER_API_KEY;
        if (typeof apiKey !== 'string' || !apiKey.trim()) {
            return sendJson(response, 503, { error: 'Trợ lý AI chưa được cấu hình. Vui lòng thử lại sau.' });
        }
        return sendJson(response, 200, {
            answer: await getOpenRouterAnswer(query, apiKey.trim(), options.fetchImpl, options.timeoutMs)
        });
    } catch (error) {
        if (!error.statusCode) console.error('Unexpected chat error:', error.message);
        return sendJson(response, error.statusCode || 500, {
            error: error.statusCode ? error.message : 'Máy chủ không thể hoàn tất yêu cầu. Vui lòng thử lại.'
        });
    }
}

function createServer(options = {}) {
    const chatOptions = {
        fetchImpl: options.fetchImpl || globalThis.fetch,
        env: options.env || process.env,
        timeoutMs: options.timeoutMs || openRouterTimeoutMs
    };
    return http.createServer(async (request, response) => {
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        response.setHeader('X-Frame-Options', 'DENY');

        let pathname;
        try {
            pathname = decodeURIComponent(new URL(request.url, 'http://service.invalid').pathname).replace(/^\/+/, '');
        } catch {
            return sendJson(response, 400, { error: 'Đường dẫn không hợp lệ.' });
        }

        if (pathname === 'api/chat') return handleChat(request, response, chatOptions);
        if (pathname === 'healthz' && request.method === 'GET') {
            return sendJson(response, 200, { status: 'ok' });
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.setHeader('Allow', 'GET, HEAD');
            return sendJson(response, 405, { error: 'Phương thức không được hỗ trợ.' });
        }
        if (pathname === 'diet-planner (2).html') {
            response.writeHead(301, { Location: '/', 'Cache-Control': 'public, max-age=86400' });
            return response.end();
        }

        const filename = pathname || 'index.html';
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
}

if (require.main === module) {
    const server = createServer();
    server.listen(port, host, () => {
        console.log(`Nutrition website listening on ${host}:${port}`);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.on(signal, () => server.close(() => process.exit(0)));
    }
}

module.exports = {
    createServer,
    getSafetyResponse
};
