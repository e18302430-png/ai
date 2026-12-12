# سلسلة الذكاء الاصطناعي + سيناريو 50 ألف طالب

## الترتيب
1. Gemini (`GEMINI_API_KEY`). الأساسي، وبيقرا PDF وصور وصوت.
2. السلسلة المجانية (`server/src/ai-chain.ts`)، بالترتيب ده أو حسب `AI_ORDER`:

| الاسم | المفتاح في Vercel | منين | مجاني؟ |
|---|---|---|---|
| Groq | `GROQ_API_KEY` | console.groq.com | ✅ |
| Cerebras | `CEREBRAS_API_KEY` | cloud.cerebras.ai | ✅ (ممكن يطلب كارت) |
| Mistral | `MISTRAL_API_KEY` | console.mistral.ai | ✅ |
| OpenRouter | `OPENROUTER_API_KEY` | openrouter.ai | ✅ (موديلات :free) |
| NVIDIA | `NVIDIA_API_KEY` | build.nvidia.com | ✅ رصيد تجربة |
| SambaNova | `SAMBANOVA_API_KEY` | cloud.sambanova.ai | ✅ |
| Cloudflare | `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` | dash.cloudflare.com ← Workers AI | ✅ حصة يومية |
| OVH AI Endpoints | `OVH_AI_ENDPOINTS_ACCESS_TOKEN` | endpoints.ai.cloud.ovh.net ← API keys | ✅ ~400 طلب/دقيقة |
| Hugging Face | `HF_TOKEN` | huggingface.co/settings/tokens | ✅ رصيد شهري صغير |
| Z.ai (GLM) | `ZAI_API_KEY` | z.ai | ✅ (glm-4.5-flash) |
| OpenTyphoon | `TYPHOON_API_KEY` | playground.opentyphoon.ai ← API Key | ✅ ~200 طلب/دقيقة |
| Cohere | `COHERE_API_KEY` | dashboard.cohere.com | ✅ مفتاح تجريبي + موديل عربي (command-r7b-arabic) |
| LLM7 | `LLM7_API_KEY` | token.llm7.io | ✅ من غير كارت |
| Ollama Cloud | `OLLAMA_API_KEY` | ollama.com/settings/keys | ✅ حدود أسبوعية |
| Together | `TOGETHER_API_KEY` | api.together.ai | ✅ موديلات Free |
| GitHub Models | `GITHUB_MODELS_TOKEN` | github.com/settings/tokens | ⚠️ ممكن يكون اتقفل |
| DeepSeek | `DEEPSEEK_API_KEY` | platform.deepseek.com | 💲 رخيص جدًا |
| OpenAI | `OPENAI_API_KEY` | platform.openai.com | 💲 |
| xAI | `XAI_API_KEY` | console.x.ai | 💲 |
| Fireworks | `FIREWORKS_API_KEY` | fireworks.ai | 💲 |
| أي حاجة OpenAI-compatible | `CUSTOM_AI_BASE_URL` + `CUSTOM_AI_KEY` + `CUSTOM_AI_MODEL` | | |

3. Claude (`ANTHROPIC_API_KEY`). مدفوع، وهو آخر واحد. في المدرّس لازم يكون `TUTOR_CLAUDE_FALLBACK=1`.

- لو موديل اتشال من عند أي شركة، غيّره من غير كود: `<الاسم>_MODEL`، زي `GROQ_MODEL=llama-3.3-70b-versatile`.
- الموديلات المجانية بتاخد **نص الـ PDF** (بنطلعه بـ unpdf). مش بتقرا الصور ولا الملفات المصوّرة ولا الصوت، ودول بيفضلوا على Gemini/Claude.
- أي مزوّد يرجّع 429 بيرتاح الوقت اللي طلبه. لو المفتاح غلط أو الموديل مش موجود بيرتاح ساعة. والمرتاح بيتعدّى في لحظة.
- حالة كل واحد بتظهر في: لوحة الإدارة ← الإعدادات ← 🔌 حالة الربط.

## سيناريو 50 ألف طالب (أسوأ حالة)
راجع الرد في المحادثة، الأرقام هناك تقديرية.
