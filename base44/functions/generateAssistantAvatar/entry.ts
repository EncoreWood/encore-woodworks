import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Makes one circular character avatar for the caller's AI assistant.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 300) : '';
    if (!description) return Response.json({ error: 'description is required' }, { status: 400 });

    const prompt = `Clean circular friendly flat-vector character avatar icon for a cabinet shop's assistant: ${description}. Centered head-and-shoulders bust or mascot face, bold simple shapes, thick rounded outlines, soft warm cream circular background, warm wood, amber and charcoal palette, subtle sparkle highlight, no text, no lettering, no logos, crisp app-icon style, 1:1 square.`;

    const result = await base44.asServiceRole.integrations.Core.GenerateImage({
      prompt,
      aspect_ratio: '1:1',
    });

    const url = result?.url;
    if (!url) return Response.json({ error: 'Image generation failed' }, { status: 500 });
    return Response.json({ url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}