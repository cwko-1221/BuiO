// A stand-in for Cloudflare: gives the replies it is told to, in order, and keeps what it was sent.
import http from 'node:http';
export async function fakeAi(replies) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', part => { raw += part; }); req.on('end', () => {
      const body = JSON.parse(raw); seen.push(body);
      const reply = replies.shift(), next = typeof reply === 'function' ? reply(body) : reply ?? 'OK';
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const send = (delta, finish = null) => res.write(`data: ${JSON.stringify({ id: 'r', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      if (typeof next === 'string') { send({ role: 'assistant', content: next }); send({}, 'stop'); }
      else { next.forEach(([name, args], index) => send({ ...(index ? {} : { role: 'assistant' }), tool_calls: [{ index, id: `c${seen.length}_${index}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })); send({}, 'tool_calls'); }
      res.end(`data: ${JSON.stringify({ id: 'r', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/v1`, seen, close: () => server.close() };
}
