---
source: "7dc39bc2053f2231"
---

وحدات GPU هي البند الأغلى في معظم ميزانيات الذكاء الاصطناعي، ومعظم الفرق لا تستخدم إلا جزءًا صغيرًا مما تدفع ثمنه. تعلّمك هذه الخريطة كيف تكتشف متى تقف وحدة GPU عاطلة وكيف تعالج ذلك، ثم كيف تتوسّع إلى عدّة وحدات GPU، وبعدها كيف تقدّم النماذج بكفاءة وتراقبها في بيئة الإنتاج.

مصدر واحد لكل خطوة، عملي وعالي التقييم، مع دورة واحدة تمنح شهادة.

**المتطلبات المسبقة:** Python ونموذج واحد درّبته بـ PyTorch. إن لم تصل إلى ذلك بعد، فابدأ بـ [خريطة مهندس MLOps المبتدئ](/roadmaps/basic-mlops-engineer/). وعندما تنتهي، فإن تخصّصَي Model Optimization و LLMOps في [خريطة MLOps للخبراء](/roadmaps/senior-mlops-engineer/) هما الخطوة التالية الطبيعية.

## المرحلة 0 — الأساسيات (الشهر 1)

قبل أن تحسّن أي شيء، افهم كيف تشغّل وحدة GPU الكود الخاص بك ولماذا تقف عاطلة.

### PyTorch

الـ Tensors و autograd و `nn.Module` وحلقات التدريب، ونقل البيانات والنماذج إلى وحدة GPU.

- [PyTorch "Learn the Basics" tutorial](https://pytorch.org/tutorials/beginner/basics/intro.html)

### كيف تنفّذ وحدات GPU التعلّم العميق

الفرق بين عبء محدود بالحوسبة (compute-bound) وعبء محدود بالذاكرة (memory-bound) وعبء محدود بالتكاليف الإضافية (overhead-bound). هذا التصوّر الذهني هو أساس كل تحسين لاحق.

- [Making Deep Learning Go Brrrr From First Principles (Horace He)](https://horace.io/brrr_intro.html)

> **مشروع المرحلة 0**
>
> درّب نموذجًا صغيرًا على GPU مجانية (Colab أو Kaggle). سجّل استغلال وحدة GPU وذاكرتها باستخدام `nvidia-smi` أثناء التدريب، واكتب ما الذي يحدّ من معدّل المعالجة (throughput) لديك.

---

## المرحلة 1 — كفاءة التدريب على GPU واحدة (الشهر 2)

استخرج كل ما تستطيع من وحدة GPU واحدة قبل أن تشتري المزيد. هنا تكمن معظم المكاسب السهلة.

### تحليل الأداء (Profiling)

اعثر على عنق الزجاجة الحقيقي (تحميل البيانات، أو تشغيل الـ kernels، أو الذاكرة) قبل أن تغيّر الكود.

- [PyTorch Profiler recipe](https://pytorch.org/tutorials/recipes/recipes/profiler_recipe.html)

### الدقة المختلطة (Mixed precision)

التدريب بـ FP16/BF16: حسابات أسرع، ونصف ذاكرة الـ activations.

- [PyTorch Automatic Mixed Precision recipe](https://pytorch.org/tutorials/recipes/recipes/amp_recipe.html)

### ضبط تحميل البيانات والذاكرة

عمّال DataLoader، والذاكرة المثبّتة (pinned memory)، وحجم الدفعة (batch size)، و `torch.compile`، وتجميع التدرّجات (gradient accumulation).

- [PyTorch Performance Tuning Guide](https://pytorch.org/tutorials/recipes/recipes/tuning_guide.html)

### الضبط الدقيق الموفّر للذاكرة

LoRA و QLoRA: اضبط النماذج الكبيرة على GPU واحدة بتدريب محوّلات (adapters) صغيرة فوق أوزان مجمّدة (ومكمّمة).

- [Hugging Face PEFT docs](https://huggingface.co/docs/peft/index)

> **مشروع المرحلة 1**
>
> خذ نموذج المرحلة 0 وحلّل أداءه. طبّق الدقة المختلطة وإصلاحات تحميل البيانات، ثم اضبط نموذجًا بأكثر من مليار معامل باستخدام QLoRA على GPU واحدة. سجّل في ملف README استغلال وحدة GPU ومعدّل المعالجة وذروة الذاكرة قبل التحسين وبعده.

---

## المرحلة 2 — التدريب الموزّع على عدّة وحدات GPU (الشهر 3-4)

عندما لا تكفي وحدة GPU واحدة: توازي البيانات (data parallelism)، والتجزئة (sharding)، وكيف تُدرَّب النماذج الكبيرة.

### التدريب الموزّع باستخدام PyTorch (بشهادة)

توزيع البيانات ونُسخ النموذج على عدّة أجهزة باستخدام Accelerate و Trainer.

- [Efficient AI Model Training with PyTorch (DataCamp)](https://www.datacamp.com/courses/efficient-ai-model-training-with-pytorch)

### التوسّع إلى النماذج الكبيرة

توازي البيانات والـ tensor والـ pipeline والتسلسل (sequence)؛ و ZeRO/FSDP؛ وتكلفة الاتصال بين الوحدات.

- [The Ultra-Scale Playbook (Hugging Face)](https://huggingface.co/spaces/nanotron/ultrascale-playbook)

### ما بعد التدريب على نطاق واسع

الضبط الخاضع للإشراف (SFT) وتحسين التفضيلات (DPO و GRPO) على عدّة وحدات GPU باستخدام أدوات تدريب مبنية على DeepSpeed/FSDP.

- [Hugging Face TRL docs](https://huggingface.co/docs/trl/index)

### تعمّق أكثر: kernels الخاصة بوحدات GPU (إضافي)

كتابة kernels بـ CUDA/Triton وتحسينها، و FlashAttention، وتحليل أداء أعباء عمل حقيقية.

- [GPU MODE lectures (GitHub)](https://github.com/gpu-mode/lectures)

> **مشروع المرحلة 2**
>
> اضبط نموذج transformer صغيرًا باستخدام Accelerate و TRL على وحدتَي GPU أو أكثر (Kaggle أو خادم سحابي). قِس كفاءة التوسّع من وحدة واحدة إلى N وحدة، واشرح أين تقصر عن التوسّع الخطي.

---

## المرحلة 3 — الاستدلال والتقديم على GPU (الشهر 5)

التدريب مهمة دفعية (batch job). أما التقديم (serving) فهو زمن الاستجابة ومعدّل المعالجة وتكلفة كل طلب.

### أساسيات الاستدلال في نماذج LLM

مرحلة prefill مقابل decode، و TTFT و TPOT، وذاكرة KV cache، والتجميع في دفعات (batching)، والموازنة بين زمن الاستجابة ومعدّل المعالجة.

- [LLM Inference Handbook (BentoML)](https://bentoml.com/llm/)

### محرّك التقديم الافتراضي

التجميع المستمر (continuous batching)، و PagedAttention، والتخزين المؤقت للبادئات (prefix caching)، وواجهة API متوافقة مع OpenAI.

- [vLLM docs](https://docs.vllm.ai/en/latest/)

### محرّك تقديم بديل

إعادة استخدام البادئات (RadixAttention) والتوليد المنظّم (structured generation). تعلّم متى يتفوّق على محرّكك الافتراضي.

- [SGLang docs](https://docs.sglang.ai/)

### تقديم محسّن لعتاد NVIDIA

أقصى أداء على عتاد NVIDIA، مقابل تعقيد أكبر.

- [TensorRT-LLM docs](https://docs.nvidia.com/tensorrt-llm/index.html)

### التكميم (Quantization)

شغّل نماذج أكبر على وحدات GPU أصغر وخفّض تكلفة كل token. اعرف ما الذي كمّمته وما الذي تغيّر في الجودة.

- [Hugging Face Quantization overview](https://huggingface.co/docs/transformers/main/en/quantization/overview)

> **مشروع المرحلة 3**
>
> ابنِ حاسبة لذاكرة KV cache (المدخلات: عدد الطبقات، ورؤوس KV، وبُعد الرأس، ونوع البيانات، وحجم الدفعة، وطول السياق؛ والمخرجات: الذاكرة وأقصى عدد من الطلبات المتزامنة). ثم قدّم نموذج LLM مفتوح الأوزان باستخدام vLLM وقارن تقديرك باستهلاك VRAM الفعلي.

---

## المرحلة 4 — القياس المرجعي ووحدات GPU في الإنتاج (الشهر 6)

قِس الأداء تحت حِمل واقعي، ثم شغّل أعباء العمل على وحدات GPU بموثوقية وراقب تكلفتها.

### القياس المرجعي لنماذج LLM

TTFT و TPOT وزمن الاستجابة p95 ومعدّل المعالجة تحت حركة مرور واقعية. لا تذكر عدد الـ tokens في الثانية أبدًا دون تعريف عبء العمل.

- [GuideLLM (GitHub)](https://github.com/neuralmagic/guidellm)

### حاويات GPU

تشغيل أعباء العمل على وحدات GPU داخل Docker.

- [NVIDIA Container Toolkit docs](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)

### وحدات GPU على Kubernetes

الجدولة، وطلبات الموارد، ومشاركة وحدات GPU بين الـ pods.

- [Kubernetes: Schedule GPUs](https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/)

### مراقبة وحدات GPU

إرسال الاستغلال والذاكرة ودرجة الحرارة والأخطاء إلى Prometheus و Grafana.

- [NVIDIA DCGM Exporter (GitHub)](https://github.com/NVIDIA/dcgm-exporter)

> **مشروع المرحلة 4**
>
> قارن نموذجًا بدقة FP16 بنموذج مكمّم على vLLM و SGLang، وقِس أداء الاثنين تحت الحِمل. انشر أفضل إعداد لديك على Kubernetes مع طلب GPU، وابنِ لوحة Grafana تعرض استغلال وحدة GPU وذاكرتها. وثّق في ملف README اختيارك للمحرّك وجودة التكميم.

---

## نصيحة صادقة

- **قِس قبل أن تحسّن.** كل تغيير يجب أن يأتي معه رقم قبل وبعد.
- **الاستغلال ليس هو الكفاءة.** وحدة GPU تعمل بنسبة 100% قد تضيّع الوقت مع ذلك. تابع معدّل المعالجة والتكلفة لكل عيّنة أو token.
- **لا تشترِ وحدات GPU لتحل مشكلة في تحميل البيانات.** حلّل الأداء أولًا.
- **اختر محرّك التقديم حسب القيود، لا حسب التفضيل.** العتاد، وهدف زمن الاستجابة، والنماذج المدعومة، ومهارة الفريق هي ما يحسم الاختيار.
- **أنهِ كل مرحلة بمشروع على GitHub** وملف README فيه أرقامك. ملف أعمالك أهم من أي شهادة.
- **الأدوات تتغيّر، والمفاهيم تبقى.** تعلّم نموذج الذاكرة والاتصال، لا واجهة API لمكتبة واحدة فقط.
