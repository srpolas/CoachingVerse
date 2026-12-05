import "server-only";

export type MessageChannel = "SMS" | "WHATSAPP";

export type SendResult = {
  ok: boolean;
  reference?: string;
  error?: string;
};

export type GatewayConfig = {
  url?: string | null;
  key?: string | null;
  sender?: string | null;
};

/**
 * Sends one message through the tenant's HTTP gateway. With no gateway
 * configured it reports a clear failure instead of pretending to deliver —
 * a queued message is never shown as sent.
 */
export async function deliverMessage(
  channel: MessageChannel,
  recipient: string,
  body: string,
  config: GatewayConfig,
): Promise<SendResult> {
  if (!config.url || !config.key) {
    return {
      ok: false,
      error: "Messaging gateway is not configured for this tenant.",
    };
  }
  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify({
        channel,
        to: recipient,
        message: body,
        sender: config.sender ?? "COACHVERSE",
      }),
    });
    if (!response.ok) {
      return { ok: false, error: `Gateway returned HTTP ${response.status}.` };
    }
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const reference =
      data.messageId ?? data.id ?? data.reference ?? response.status;
    return { ok: true, reference: String(reference) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not reach the gateway.",
    };
  }
}

/** Replaces {Tag} placeholders; unknown tags are left untouched. */
export function mergeTags(
  body: string,
  context: Record<string, string | number | null | undefined>,
): string {
  return body.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = context[key];
    return value == null ? match : String(value);
  });
}
