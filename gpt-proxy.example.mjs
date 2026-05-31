const NAME_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "hanja", "meaning", "summary", "traits", "cards"],
  properties: {
    name: {
      type: "string",
      description: "2~3글자의 한국어 이름"
    },
    hanja: {
      type: "string",
      description: "가능하면 한자 표기, 아니면 빈 문자열"
    },
    meaning: {
      type: "string",
      description: "이름의 짧은 뜻"
    },
    summary: {
      type: "string",
      description: "결과 화면에 크게 보여줄 1~2문장 설명"
    },
    traits: {
      type: "array",
      items: { type: "string" }
    },
    cards: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "body"],
        properties: {
          title: { type: "string" },
          body: { type: "string" }
        }
      }
    }
  }
};

const corsHeaders = (origin, env) => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || origin || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});

const extractOutputText = (response) => {
  if (typeof response.output_text === "string") return response.output_text;

  return response.output
    ?.flatMap((item) => item.content || [])
    ?.find((content) => typeof content.text === "string")
    ?.text || "";
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (request.method !== "POST") {
      return Response.json({ error: "POST only" }, { status: 405, headers });
    }

    if (!env.OPENAI_API_KEY) {
      return Response.json({ error: "OPENAI_API_KEY is missing" }, { status: 500, headers });
    }

    const payload = await request.json();

    const openaiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || "gpt-5.4-mini",
        instructions: [
          "너는 한국어 작명 앱 '천명각'의 작명가다.",
          "사용자의 관상 특징과 네 가지 답변을 반드시 반영해 이름을 만든다.",
          "사주, 관상, 운명은 엔터테인먼트 해석으로만 다루고 확정적인 예언처럼 말하지 않는다.",
          "말투는 신비로운 무당 캐릭터처럼 하되 과장된 위협이나 저주는 피한다.",
          "이미 널리 쓰이는 후보 중 하나를 고르는 느낌보다, 답변 조합에 맞춘 새 결과처럼 느껴지게 한다.",
          "반드시 JSON 스키마에 맞는 한국어 결과만 생성한다."
        ].join("\n"),
        input: JSON.stringify(payload),
        text: {
          format: {
            type: "json_schema",
            name: "cheonmyeong_name_result",
            strict: true,
            schema: NAME_SCHEMA
          }
        }
      })
    });

    const data = await openaiResponse.json();

    if (!openaiResponse.ok) {
      return Response.json({ error: "OpenAI request failed", detail: data }, { status: openaiResponse.status, headers });
    }

    return Response.json(JSON.parse(extractOutputText(data)), { headers });
  }
};
