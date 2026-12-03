'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
const maxBodyBytes = 16 * 1024;
const rateLimitWindowMs = 60 * 1000;
const maxChatRequestsPerWindow = 30;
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

function answerNutritionQuestion(query) {
    const safetyResponse = getSafetyResponse(query);
    if (safetyResponse) return safetyResponse;

    const normalized = query.toLocaleLowerCase('vi');
    if (/\b(?:em|mình|tôi)\s*(?:là\s*)?(?:[6-9]|1[0-7])\s*tuổi\b|\b(?:[6-9]|1[0-7])\s*tuổi\b/i.test(normalized)) {
        return 'Với người dưới 18 tuổi, nhu cầu dinh dưỡng thay đổi theo tuổi và tăng trưởng; công cụ không phân loại BMI và không đưa kế hoạch thay đổi cân nặng. Hãy trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng nhi nếu cần điều chỉnh cân nặng. Mình có thể chia sẻ kiến thức ăn uống cân bằng chung, không thay thế tư vấn y tế.';
    }
    if (/bmi|chỉ số cơ thể/.test(normalized)) {
        return 'BMI được tính bằng cân nặng (kg) chia cho bình phương chiều cao (m). Đây chỉ là chỉ số sàng lọc tham khảo, không phải chẩn đoán; với người dưới 18 tuổi, BMI cần được đánh giá theo tuổi và giới tính bởi chuyên gia.';
    }
    if (/dị ứng|đậu phộng|hải sản|trứng|ăn chay/.test(normalized)) {
        return 'Hãy kiểm tra kỹ nhãn thành phần và hỏi nơi chế biến về nguy cơ nhiễm chéo. Danh sách nguyên liệu không thể bảo đảm an toàn tuyệt đối; nếu từng có phản ứng dị ứng nghiêm trọng, hãy hỏi bác sĩ.';
    }
    if (/thực đơn|món ăn|bữa ăn/.test(normalized)) {
        return 'Một bữa ăn cân bằng có thể gồm rau quả, nguồn đạm phù hợp và tinh bột. Nếu muốn gợi ý cụ thể, hãy cho biết món bạn thích, nguyên liệu sẵn có và thực phẩm cần tránh.';
    }
    return 'Mình có thể chia sẻ thông tin dinh dưỡng phổ thông về bữa ăn, thực phẩm và thói quen lành mạnh. Bạn muốn hỏi điều gì cụ thể? Câu trả lời không thay thế tư vấn của bác sĩ hoặc chuyên gia dinh dưỡng.';
}

function requireAdultAge(age) {
    if (!Number.isInteger(age) || age < 6 || age > 80) {
        throw Object.assign(new Error('Hãy nhập hồ sơ tuổi hợp lệ từ 6 đến 80 trước khi dùng trợ lý.'), { statusCode: 400 });
    }
    if (age < 18) {
        throw Object.assign(new Error('Trợ lý dinh dưỡng chỉ dành cho người từ 18 tuổi trở lên. Người dưới 18 tuổi vui lòng tham khảo chuyên gia dinh dưỡng nhi.'), { statusCode: 403 });
    }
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

    try {
        const payload = await readJsonBody(request);
        if (!payload || typeof payload.query !== 'string' || !payload.query.trim() || payload.query.length > 1000) {
            return sendJson(response, 400, { error: 'Câu hỏi cần có nội dung và không vượt quá 1.000 ký tự.' });
        }
        requireAdultAge(payload.age);
        return sendJson(response, 200, {
            answer: answerNutritionQuestion(payload.query.trim())
        });
    } catch (error) {
        if (!error.statusCode) console.error('Unexpected local assistant error:', error.message);
        return sendJson(response, error.statusCode || 500, {
            error: error.statusCode ? error.message : 'Máy chủ không thể hoàn tất yêu cầu. Vui lòng thử lại.'
        });
    }
}

function createServer() {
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

        if (pathname === 'api/chat') return handleChat(request, response);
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
    answerNutritionQuestion,
    createServer,
    getSafetyResponse
};
