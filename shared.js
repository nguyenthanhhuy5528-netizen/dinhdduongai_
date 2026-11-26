(function () {
    'use strict';

    const maxHistoryMessages = 4;
    const timeoutMs = 30000;
    let lichSu = [];

    async function hoiTroLy(cauHoi, history) {
        const response = await request(cauHoi, { history });
        return response.answer;
    }

    function decodeAnswer(raw, contentType) {
        const text = raw.trim();
        if (!text) throw new Error('Trợ lý trả về nội dung rỗng.');

        if (/text\/event-stream/i.test(contentType) || text.startsWith('data:')) {
            let answer = '';
            let conversationId = '';
            for (const block of text.split(/\r?\n\r?\n/)) {
                let eventName = '';
                for (const line of block.split(/\r?\n/)) {
                    if (line.startsWith('event:')) eventName = line.slice(6).trim();
                    if (!line.startsWith('data:')) continue;
                    const data = line.slice(5).trim();
                    if (!data || data === '[DONE]') continue;
                    let payload;
                    try {
                        payload = JSON.parse(data);
                    } catch (_) {
                        answer += data;
                        continue;
                    }
                    if (eventName === 'error' || payload.event === 'error' || payload.error || payload.code) {
                        throw new Error(payload.message || 'Trợ lý báo lỗi khi xử lý yêu cầu.');
                    }
                    if (typeof payload.answer === 'string') answer += payload.answer;
                    else if (typeof payload.text === 'string') answer += payload.text;
                    if (payload.conversation_id) conversationId = payload.conversation_id;
                }
            }
            if (!answer.trim()) throw new Error('Trợ lý trả về nội dung rỗng.');
            return { answer: answer.trim(), conversation_id: conversationId };
        }

        let payload;
        try {
            payload = JSON.parse(text);
        } catch (_) {
            if (/application\/(json|[^;]+\+json)/i.test(contentType)) {
                throw new Error('Định dạng phản hồi từ trợ lý không hợp lệ.');
            }
            return { answer: text, conversation_id: '' };
        }

        if (typeof payload === 'string') {
            if (!payload.trim()) throw new Error('Trợ lý trả về nội dung rỗng.');
            return { answer: payload.trim(), conversation_id: '' };
        }
        if (!payload || typeof payload !== 'object') {
            throw new Error('Trợ lý trả về nội dung không hợp lệ.');
        }
        if (Array.isArray(payload)) {
            const answer = payload.map(chunk => chunk && (chunk.answer || chunk.text || ''))
                .filter(value => typeof value === 'string').join('');
            if (!answer.trim()) throw new Error('Trợ lý trả về nội dung rỗng.');
            return { answer: answer.trim(), conversation_id: '' };
        }
        if (payload.error || payload.code) {
            throw new Error(payload.message || payload.error || 'Trợ lý báo lỗi khi xử lý yêu cầu.');
        }
        const answer = [payload.answer, payload.text, payload.content, payload.output_text]
            .find(value => typeof value === 'string' && value.trim());
        if (!answer) throw new Error('Trợ lý trả về nội dung rỗng.');
        return { answer: answer.trim(), conversation_id: payload.conversation_id || '' };
    }

    async function request(query, options) {
        if (typeof query !== 'string' || !query.trim()) throw new Error('Hãy nhập nội dung cần gửi.');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({
                    query: query.trim(),
                    history: options && Array.isArray(options.history) ? options.history : []
                }),
                signal: controller.signal
            });
            const raw = await response.text();
            if (!response.ok) {
                let errorMessage = '';
                try {
                    const errorBody = JSON.parse(raw);
                    errorMessage = errorBody.error || errorBody.message || '';
                } catch (_) {}
                if (response.status === 429) {
                    throw new Error(errorMessage || 'API đang giới hạn yêu cầu. Vui lòng thử lại sau.');
                }
                if (response.status >= 500) {
                    throw new Error(errorMessage || 'Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau.');
                }
                throw new Error(errorMessage || `Yêu cầu bị từ chối (HTTP ${response.status}).`);
            }
            return decodeAnswer(raw, response.headers.get('content-type') || '');
        } catch (error) {
            if (error.name === 'AbortError') throw new Error('Hết thời gian chờ phản hồi từ trợ lý.');
            if (error instanceof TypeError) {
                throw new Error('Không thể kết nối đến máy chủ AI. Hãy kiểm tra kết nối hoặc thử lại sau.');
            }
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    }

    const ai = Object.freeze({ request, decodeAnswer });
    window.NutritionAI = ai;

    function addMessage(text, sender, isError) {
        const message = document.createElement('div');
        message.className = `nutrition-chat-widget__message nutrition-chat-widget__message--${sender}`;
        if (isError) message.classList.add('nutrition-chat-widget__message--error');
        message.textContent = text;
        const messages = document.getElementById('nutrition-chat-messages');
        messages.appendChild(message);
        messages.scrollTop = messages.scrollHeight;
        return message;
    }

    window.resetNutritionChat = function () {
        lichSu = [];
        const messages = document.getElementById('nutrition-chat-messages');
        if (messages) {
            messages.replaceChildren();
            addMessage('Xin chào! Bạn muốn hỏi gì về dinh dưỡng hôm nay?', 'assistant', false);
        }
    };

    function initChat() {
        const form = document.getElementById('nutrition-chat-form');
        if (!form) return;
        const input = document.getElementById('nutrition-chat-input');
        const sendButton = document.getElementById('nutrition-chat-send');
        let busy = false;

        input.addEventListener('keydown', event => {
            if (event.key !== 'Enter' || event.shiftKey) return;
            event.preventDefault();
            if (typeof form.requestSubmit === 'function') form.requestSubmit();
            else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        });

        form.addEventListener('submit', async event => {
            event.preventDefault();
            const message = input.value.trim();
            if (!message || busy) return;

            input.value = '';
            busy = true;
            input.disabled = true;
            sendButton.disabled = true;
            addMessage(message, 'user', false);
            const reply = addMessage('Đang trả lời...', 'assistant', false);
            reply.classList.add('nutrition-chat-widget__loading');

            try {
                const query = typeof window.buildNutritionChatPrompt === 'function'
                    ? window.buildNutritionChatPrompt(message)
                    : message;
                const conciseQuery = `Hãy trả lời ngắn gọn, đi thẳng vào trọng tâm (khoảng 3–5 câu, trừ khi câu hỏi cần giải thích kỹ).\n\n${query}`;
                const answer = await hoiTroLy(conciseQuery, lichSu.slice(-maxHistoryMessages));
                lichSu.push(
                    { role: 'user', content: message },
                    { role: 'assistant', content: answer }
                );
                lichSu = lichSu.slice(-maxHistoryMessages);
                reply.textContent = answer;
                reply.classList.remove('nutrition-chat-widget__loading');
            } catch (error) {
                reply.textContent = error.message;
                reply.classList.remove('nutrition-chat-widget__loading');
                reply.classList.add('nutrition-chat-widget__message--error');
            } finally {
                busy = false;
                input.disabled = false;
                sendButton.disabled = false;
                input.focus();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initChat, { once: true });
    } else {
        initChat();
    }
}());
