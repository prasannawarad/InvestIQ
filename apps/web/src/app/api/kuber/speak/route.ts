import { speak } from "@investiq/kuber";
import { corsHeaders, corsPreflight, errorResponse, parseBody } from "../../../../lib/apiRequest";
import { allowSpeechCall, clientKey } from "../../../../lib/rateLimit";
import { MAX_SPEAK_BODY_BYTES, SpeakRequestSchema } from "../../../../lib/requestSchemas";

export const OPTIONS = corsPreflight;

export async function POST(request: Request) {
  const body = await parseBody(request, SpeakRequestSchema, MAX_SPEAK_BODY_BYTES);
  if (!body.ok) return body.response;

  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (!apiKey || !voiceId) return errorResponse("Voice is not set up here. You can still read the reply.", 503);
  if (!allowSpeechCall(clientKey(request))) {
    return errorResponse("That is a lot of listening at once. Please wait a minute and try again.", 429);
  }

  try {
    const audio = await speak(body.data.text, {
      apiKey,
      voiceId,
      modelId: process.env.ELEVENLABS_MODEL_ID?.trim() || undefined,
    });
    return new Response(audio, {
      headers: { ...corsHeaders, "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.warn("[kuber/speak]", error instanceof Error ? error.message : "failed");
    return errorResponse("Kuber's voice is not available right now. You can still read the reply.", 502);
  }
}
