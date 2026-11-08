import { NextResponse } from 'next/server';
import { BodyTooLarge, clientIp, isSameOriginRequest, readLimitedBody } from '@/lib/http/request-guards';
import { createFailureLimiter } from '@/lib/security/rate-limit';
import { addLead, readLeadInput } from '@/lib/site/service';

// Five requests per address per hour; every submission counts, accepted or not.
const limiter = createFailureLimiter('site-leads', 5, 60 * 60 * 1000);

/**
 * POST /api/site/leads { name, company, phone, email?, fleet_size?, message?, page, website }: the
 * website's request-a-demo form (design.md D14). Same origin only, rate-limited, validated; the
 * `website` field is a honeypot, answered like a success so bots learn nothing.
 */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const ip = clientIp(req);
  if (await limiter.isBlocked(ip)) return NextResponse.json({ error: 'أرسلت طلبات كثيرة. حاول مرة أخرى بعد ساعة.' }, { status: 429 });
  await limiter.recordFailure(ip);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(await readLimitedBody(req, 8 * 1024)));
  } catch (error) {
    return NextResponse.json({ error: error instanceof BodyTooLarge ? 'الطلب أكبر من المسموح' : 'طلب غير صالح' }, { status: 400 });
  }
  const input = readLeadInput(body);
  if (!input.ok) {
    if (input.honeypot) return NextResponse.json({ ok: true }, { status: 201 });
    return NextResponse.json(input.field ? { error: input.error, field: input.field } : { error: input.error }, { status: input.status });
  }
  await addLead(input.value);
  return NextResponse.json({ ok: true }, { status: 201 });
}
