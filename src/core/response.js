// Neutral response given to custom methods as `ctx.res`.
// Nothing is written while the method runs: when it ends, the core builds the reply
// ({ status, headers, body }) and the HTTP adapter sends it.
export default function createResponse() {
    const reply = { status: 200, headers: {}, body: undefined };
    let sent = false;

    const res = {
        status(code) {
            reply.status = code;
            return res;
        },
        header(name, value) {
            reply.headers[name.toLowerCase()] = value;
            return res;
        },
        // The method sends the body itself: its return value is ignored.
        send(body) {
            if (sent) throw new Error('ExposerJS: ctx.res.send() was already called');
            sent = true;
            reply.body = body;
            return res;
        },
        get sent() {
            return sent;
        },
    };

    // Reply to send: the body given to send(), or else the method's return value.
    const toReply = value => (sent ? reply : { ...reply, body: value });
    return { res, toReply };
}
