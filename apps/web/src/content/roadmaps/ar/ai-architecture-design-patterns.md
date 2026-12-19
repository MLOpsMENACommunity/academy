---
source: "1b32e3a8725d6467"
---

هذه الخريطة للمهندسين الذين يستطيعون بالفعل استدعاء API لنموذج LLM، ويحتاجون الآن إلى تصميم النظام كاملًا: أي المكوّنات يستخدمون، وكيف يربطونها، ومتى يتفوّق سير عمل بسيط (workflow) على الوكيل (agent). ولا تغطي تدريب النماذج.

هي مبنية على مصادر مجانية. وحيث يوجد خيار مدفوع، يأتي تحتها كبديل، ولن تحتاج إلى الاثنين أبدًا. بعض الدورات المجانية تتقاضى رسومًا على الشهادة فقط، لذلك توضّح كل خطوة أيّها كذلك.

المدة الواقعية: 4 أشهر بمعدّل 5–6 ساعات أسبوعيًا. أنهِ كل مرحلة بمشروع على GitHub.

## المرحلة 1 — التصوّر الذهني (الشهر 1)

قبل أن تختار إطار عمل، تعلّم الفرق بين سير العمل والوكيل. سير العمل يتبع مسارًا يحدّده الكود الخاص بك. أما الوكيل فيقرّر خطوته التالية بنفسه. الوكلاء أعلى تكلفة وأصعب في تتبّع الأخطاء، ولذلك فإن معظم المهام لا تحتاج إلا إلى سير عمل جيد.

### سير العمل مقابل الوكلاء

الأنماط الأربعة التي يُبنى منها كل نظام ذكاء اصطناعي تقريبًا: تسلسل الـ prompts (prompt chaining)، والتوجيه (routing)، والتوازي (parallelization)، والوكلاء.

- **الأساسي (مجاني):** [Building Effective Agents (Anthropic engineering blog)](https://www.anthropic.com/engineering/building-effective-agents)

> **مشروع المرحلة 1**
>
> اختر مهمة تعرفها، مثل تلخيص تذكرة دعم فني وكتابة مسودة رد. صمّمها مرتين على الورق، مرة كسير عمل ومرة كوكيل. واكتب نصف صفحة عن أيّهما ستطلقه ولماذا.

---

## المرحلة 2 — أنماط تصميم الوكلاء (الشهر 1-2)

تعلّم الآن ما يجعل الوكيل مفيدًا: المراجعة الذاتية (reflection، أي أن يتحقّق من إجابته بنفسه)، واستخدام الأدوات، والتخطيط، والتعاون بين عدّة وكلاء.

### أنماط الوكلاء عمليًا

تغطي الدورة المجانية أساسيات الوكلاء، والأدوات، وثلاثة أُطر عمل. أما الدورة المدفوعة فتعلّم الأنماط الأربعة بلغة Python الصرفة، دون أي إطار عمل يعترض الطريق.

- **الأساسي (مجاني):** [AI Agents Course, Units 1–2 (Hugging Face). A certificate is included if you finish the assignments.](https://huggingface.co/learn/agents-course/unit0/introduction)
- **البديل (مدفوع):** [Agentic AI by Andrew Ng (DeepLearning.AI). Needs a Pro plan for the labs and the certificate.](https://www.deeplearning.ai/courses/agentic-ai)

> **مشروع المرحلة 2**
>
> ابنِ "مساعد بحث" يبحث في موضوع ما، ويكتب ملخصًا قصيرًا، ثم يراجع ملخصه ويصحّحه. سجّل كل خطوة يقوم بها.

---

## المرحلة 3 — التنسيق (Orchestration) (الشهر 2)

عندما تصبح لديك عدّة خطوات وعدّة وكلاء، تصبح كومة جمل if فوضوية. إطار التنسيق يتحكّم في التدفّق نيابة عنك: من يعمل بعد ذلك، وما الذي يُحفَظ في الذاكرة، ومتى يتدخّل إنسان. ابدأ بـ LangGraph، ثم انظر في إطار عمل آخر لترى طريقة مختلفة في التفكير في المشكلة نفسها.

### LangGraph (ابدأ من هنا)

يتيح لك LangGraph رسم النظام كمخطّط (graph): كل خطوة عقدة، وكل قرار سهم. وتحصل أيضًا على الذاكرة، وعلى إمكانية الإيقاف المؤقت والاستئناف.

- **الأساسي (مجاني):** [Introduction to LangGraph (LangChain Academy)](https://academy.langchain.com/courses/intro-to-langgraph)
- **البديل (مدفوع، بشهادة):** [Multi-Agent Systems with LangGraph (DataCamp, about 2h45)](https://www.datacamp.com/courses/multi-agent-systems-with-langgraph). تغطي تصميمَي السرب (swarm) والمشرف (supervisor).

### أُطر تنسيق أخرى (اختر واحدًا للمقارنة)

كل إطار عمل يجيب عن السؤال نفسه بطريقته. لا تحتاج إليها كلها. اختر واحدًا، وأعد بناء مشروع المرحلة 2 به، ولاحظ ما الذي يبدو أسهل وما الذي يبدو أصعب.

- **CrewAI: فريق من الوكلاء بأدوار.** تعطي كل وكيل دورًا وهدفًا وأدوات، ويعمل الفريق معًا. [Multi AI Agent Systems with crewAI (DeepLearning.AI, about 3 hours). Free to watch; the accomplishment needs a Pro plan.](https://www.deeplearning.ai/courses/multi-ai-agent-systems-with-crewai)
- **Microsoft Agent Framework: مخطّطات مع ميزات للمؤسسات.** هو خليفة AutoGen و Semantic Kernel، وبنته الفرق نفسها، ويضيف سير عمل يمنحك تحكّمًا صريحًا في ترتيب تشغيل الوكلاء. أصبح AutoGen الآن في وضع الصيانة فقط، وتوصي Microsoft بالإطار الجديد للمشاريع الجديدة. [Microsoft Agent Framework overview (Microsoft Learn)](https://learn.microsoft.com/en-us/agent-framework/overview/)
- **Google ADK: تسلسل هرمي من الوكلاء.** وكيل رئيسي يفوّض المهام إلى وكلاء فرعيين، مع تتبّع (tracing) وتقييم مدمجَين. [Build an agent team (ADK tutorials)](https://google.github.io/adk-docs/tutorials/)
- **OpenAI Agents SDK: التسليم (handoffs) أو المدير.** نمطان بسيطان: مدير يستدعي وكلاء متخصّصين كأدوات، أو وكيل فرز يسلّم المحادثة إلى وكيل متخصّص. [OpenAI Agents SDK quickstart](https://openai.github.io/openai-agents-python/quickstart/)
- **LlamaIndex: سير عمل مبني حول بياناتك.** يقدّم سير عمل مدمجًا لعدّة وكلاء مع التسليم، ونمط المنسّق (orchestrator)، ومخطّطًا تبنيه بنفسك. [Multi-agent patterns in LlamaIndex](https://developers.llamaindex.ai/python/framework/understanding/agent/multi_agent/)

> **مشروع المرحلة 3**
>
> أعد بناء مساعد البحث كمخطّط بمشرف (supervisor graph) في LangGraph. وكيل يبحث، ووكيل يكتب، ووكيل يراجع. ثم أعد بناء التدفّق نفسه في إطار عمل آخر من القائمة، واكتب نصف صفحة تقارن بينهما: كيف تتحكّم في الترتيب، وكيف تتتبّع الأخطاء، وأيّهما ستختار لمشروع حقيقي.

---

## المرحلة 4 — معمارية RAG (الشهر 3)

يعطي RAG النموذج مستنداتك الخاصة ليجيب من الحقائق بدلًا من التخمين. استدعاء النموذج هو الجزء السهل. أما الأجزاء الصعبة فتأتي قبله: كيف تقسّم المستندات، وأي قاعدة بيانات متّجهية تستخدم، وكيف تسترجع، وكيف تتحقّق من الإجابات.

### استرجاع يمكنك الوثوق به

- **الأساسي (مجاني):** [Building and Evaluating Advanced RAG (DeepLearning.AI)](https://www.deeplearning.ai/short-courses/building-evaluating-advanced-rag/). الشهادة تحتاج إلى خطة Pro.
- **البديل (مدفوع):** [Retrieval Augmented Generation (DeepLearning.AI, the full course)](https://www.deeplearning.ai/courses/retrieval-augmented-generation). الوحدة الأولى فقط متاحة كمعاينة مجانية، والشهادة تحتاج إلى Pro.

> **مشروع المرحلة 4**
>
> ابنِ نظام RAG على مستندات بالعربية أو بالإنجليزية أو بكلتيهما. اكتب 20 سؤال اختبار معروفة إجاباتها، وقِس كم سؤالًا يجيب عنه نظامك بشكل صحيح.

---

## المرحلة 5 — البروتوكولات (الشهر 3)

معياران مفتوحان يربطان أنظمة الذكاء الاصطناعي، ومن السهل الخلط بينهما. **MCP** يربط وكيلًا واحدًا بأدواته وبياناته. و **A2A** يربط وكيلًا بوكيل آخر. يؤدّيان وظيفتين مختلفتين ويعملان معًا بشكل جيد.

### MCP: من الوكيل إلى الأدوات

تبني خادم MCP بلغة Python وتتعلّم مكوّناته الأساسية الثلاثة: الأدوات (tools)، والموارد (resources)، والـ prompts.

- **الأساسي (مجاني):** [Introduction to Model Context Protocol (Anthropic Academy, about 1 hour)](https://anthropic.skilljar.com/introduction-to-model-context-protocol)

### A2A: من وكيل إلى وكيل

التوثيق الرسمي هو المصدر الأساسي هنا. والدورة القصيرة نسخة عملية إن كنت تفضّل الفيديو.

- **الأساسي (مجاني):** [Agent2Agent (A2A) Protocol documentation](https://a2a-protocol.org/)
- **البديل (فيديو، مشاهدته مجانية):** [A2A: The Agent2Agent Protocol (DeepLearning.AI, 1h27)](https://www.deeplearning.ai/short-courses/a2a-the-agent2agent-protocol). الاختبارات والمشاريع تحتاج إلى خطة Pro.

> **مشروع المرحلة 5**
>
> غلّف إحدى أدواتك (بحثًا في قاعدة بيانات أو بحثًا في الملفات) كخادم MCP، واربط به وكيل المرحلة 3. ثم اكتب مذكّرة تصميم من صفحة واحدة: لو امتلك فريقان وكيلًا لكل منهما، فأين سيأتي دور A2A؟

---

## المرحلة 6 — الجاهزية لبيئة الإنتاج (الشهر 4)

الخطأ البرمجي العادي يوقف برنامجك. أما خطأ الذكاء الاصطناعي فيعطي إجابة خاطئة بثقة، ولا يلاحظه أحد لمدة أسبوع. ابنِ ثلاث عادات: تتبّع كل خطوة، وقيّم على مجموعة اختبار ثابتة، وراقب بعد الإطلاق.

### التقييم والتتبّع والمراقبة

- **الأساسي (مجاني):** [Building Reliable Agents (LangChain Academy)](https://academy.langchain.com/courses/building-reliable-agents)
- **البديل:** [Evaluating AI Agents (DeepLearning.AI with Arize)](https://www.deeplearning.ai/courses/evaluating-ai-agents). تغطي التتبّع والتقييم والمراقبة.

> **مشروع المرحلة 6**
>
> المشروع الختامي. خذ أفضل نظام بنيته في المراحل 3–5. أضف إليه التتبّع، ومجموعة تقييم ثابتة من 30 سؤالًا على الأقل، وملف Dockerfile، وملف README فيه مخطّط للمعمارية. وارفعه على GitHub.

---

## قنوات YouTube يجب أن تتابعها

- [DeepLearning.AI](https://www.youtube.com/@Deeplearningai)
- [MLOps Community](https://www.youtube.com/c/MLOpscommunity)
- [MLOps MENA Community (all session recordings)](https://www.youtube.com/@MLOpsMENACommunity)

## نشرات ومدوّنات مجانية

- [The Batch (Andrew Ng)](https://www.deeplearning.ai/the-batch/)
- [Hugging Face blog](https://huggingface.co/blog)
- [LangChain blog](https://blog.langchain.com)

## نصيحة صادقة

- **ابنِ مشاريع، ولا تكتفِ بمشاهدة الفيديوهات.** مستودع فيه تتبّع ومجموعة اختبار يقول أكثر مما تقوله شهادة.
- **ابدأ بسير عمل.** إن كنت تستطيع كتابة الخطوات مسبقًا، فاكتبها. ولا تستخدم وكيلًا إلا حين لا تستطيع.
- **اختر إطار عمل واحدًا وأنهِ مشروعًا به.** أُطر العمل تتغيّر بسرعة، أما الأنماط التي تحتها فلا تتغيّر.
- **اكتب أسئلة الاختبار مبكرًا.** "يبدو صحيحًا" ليس اختبارًا. احتفظ بأسئلة المرحلة 4 وأعد استخدامها.
- **اختبر بنصوص عربية حقيقية من اليوم الأول.** الاسترجاع والتقسيم والتقييم تتصرّف بشكل مختلف مع العربية.
- **أبقِ التصاميم بسيطة.** الفرق هنا صغيرة في الغالب، والتصميم الذي يستطيع زميلك قراءته في فترة بعد الظهر أفضل من تصميم ذكي.
- **لا تخلط بين MCP و A2A.** MCP من الوكيل إلى الأداة. و A2A من وكيل إلى وكيل.
