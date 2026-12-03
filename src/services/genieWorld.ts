import {GoogleGenAI} from '@google/genai';

export type GenieMoveKey =
  | 'key_w'
  | 'key_a'
  | 'key_s'
  | 'key_d'
  | 'arrow_up'
  | 'arrow_down'
  | 'arrow_left'
  | 'arrow_right';

export interface GenieWorldHandle {
  sendKey: (action: 'key_down' | 'key_up', input: GenieMoveKey) => Promise<void>;
  steerWorld: (text: string) => Promise<void>;
  stop: () => Promise<void>;
}

/**
 * Connects to Genie 4 (`models/genie-4`) via WebRTC Live Interactions API
 * using ONLY a short-lived ephemeral auth token minted server-side at `/api/genie/session`.
 * Always calls `session.complete()` on stop/unmount to end generation cleanly.
 */
export async function launchBelshinaGenieWorld(
  videoEl: HTMLVideoElement,
  worldPrompt: string,
  onStatus: (msg: string) => void,
  onError: (msg: string) => void,
  onEnded: () => void
): Promise<GenieWorldHandle> {
  onStatus('Запрос эфемерного токена Genie 4 с сервера…');
  const tokenRes = await fetch('/api/genie/session', {method: 'POST'});
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    interactionId?: string;
    authToken?: string;
    error?: string;
  };
  if (!tokenRes.ok || !tokenJson.interactionId || !tokenJson.authToken) {
    throw new Error(
      tokenJson.error || 'Не удалось получить токен Genie 4 от сервера.'
    );
  }

  onStatus('Подключение WebRTC-потока Genie 4 (720p @ 24fps)…');
  const clientAi = new GoogleGenAI({
    apiKey: tokenJson.authToken,
    apiVersion: 'v1beta',
  });

  const session = await clientAi.interactions.connect(tokenJson.interactionId, {
    transport: 'webrtc',
  });
  session.transport.setVideoElement(videoEl);

  const ended = (async () => {
    try {
      for await (const event of session.receive()) {
        if (event.event_type === 'error') {
          onError(event.error?.message ?? 'Ошибка сессии Genie 4.');
        } else if (event.event_type === 'interaction.completed') {
          onEnded();
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  })();

  await session.send({
    event_type: 'world_setup',
    world_prompt: {text: worldPrompt},
  });

  onStatus('Мир стадиона «Спартак» активен — управляйте WASD и стрелками (лимит 120 сек).');

  const sendKey = async (action: 'key_down' | 'key_up', input: GenieMoveKey) => {
    await session.send({event_type: 'user_action', action, input});
  };

  let cooldownUntil = 0;
  const steerWorld = async (text: string) => {
    if (Date.now() < cooldownUntil) return;
    cooldownUntil = Date.now() + 2000;
    for (let i = 0; i < 10; i++) {
      await session.send(text);
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    try {
      await session.complete();
      await ended;
    } catch {
      session.detach();
    }
  };

  return {sendKey, steerWorld, stop};
}
