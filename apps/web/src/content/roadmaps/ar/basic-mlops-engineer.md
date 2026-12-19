---
source: "4028c591528db3ad"
---

هذه هي الخريطة التي كنت سأعطيها لنفسي في بداياتي، وهي تركّز على المصادر المجانية والمفتوحة المصدر، لأن المعرفة الحقيقية في هذا المجال موجودة على GitHub و YouTube، لا خلف اشتراكات مكلفة.

إن كنت طالبًا أو مهندس تعلّم آلي أو مهندس برمجيات أو عالم بيانات وتريد دخول مجال MLOps، فهذه الخريطة لك. المدة الواقعية: من 6 إلى 9 أشهر بمعدّل 10 إلى 15 ساعة أسبوعيًا.

## المرحلة 0 — الأساسيات (الشهر 1-2)

قبل أن تلمس أي أداة من أدوات MLOps، ابنِ أساسًا متينًا في أربعة مجالات.

### Python

البرمجة كائنية التوجّه (OOP)، والـ decorators، والبيئات الافتراضية، وتلميحات الأنواع (type hints)، و numpy/pandas/scikit-learn.

- [freeCodeCamp Python Course (YouTube)](https://www.youtube.com/watch?v=rfscVS0vtbw)
- [Real Python](https://realpython.com)

### Linux و Bash

كل خادم في بيئة الإنتاج يعمل بنظام Linux. تحتاج أن تكون مرتاحًا في استخدام سطر الأوامر.

- [MIT "The Missing Semester" (official site)](https://missing.csail.mit.edu)
- [Missing Semester YouTube playlist](https://www.youtube.com/playlist?list=PLyzOVJj3bHQuloKGG59rS43e29ro7I57J)

### Git و GitHub

الفروع (branching)، والدمج (merging)، وطلبات الدمج (pull requests)، والعمل ضمن فريق.

- ["Pro Git" book (free)](https://git-scm.com/book/en/v2)
- [freeCodeCamp Git & GitHub tutorial](https://www.youtube.com/watch?v=RGOj5yH7evk)

### أساسيات التعلّم الآلي

لا تحتاج إلى دكتوراه، لكنك تحتاج إلى فهم الأساسيات: التعلّم الخاضع للإشراف مقابل غير الخاضع للإشراف، وتقسيم البيانات إلى train/val/test، والإفراط في التخصيص (overfitting)، ومقاييس التقييم.

- [Andrew Ng's "Machine Learning Specialization" (Coursera, audit free)](https://www.coursera.org/specializations/machine-learning-introduction)
- [StatQuest with Josh Starmer (YouTube)](https://www.youtube.com/@statquest)

> **مشروع المرحلة 0**
>
> ابنِ مشروع تعلّم آلي صغيرًا بهيكل مجلدات سليم وبيئة افتراضية، في مستودع GitHub مرتّب مع ملف README جيد.

---

## المرحلة 1 — هندسة البرمجيات للتعلّم الآلي (الشهر 3)

هذا ما يميّز مهندس MLOps عن مستخدم Jupyter notebook.

### Docker

تغليف التطبيقات في حاويات هو المهارة الأولى في MLOps.

- [TechWorld with Nana (YouTube channel)](https://www.youtube.com/@TechWorldwithNana)
- [Docker crash course (3 hours)](https://www.youtube.com/watch?v=3c-iBn73dDE)
- [Docker official docs](https://docs.docker.com/get-started/)

### FastAPI

تغليف نموذجك كواجهة REST API. الدليل الرسمي لـ FastAPI هو أوضح توثيق رأيته في حياتي، فاجمع بينه وبين قناة ArjanCodes على YouTube.

- [FastAPI official tutorial](https://fastapi.tiangolo.com/tutorial/)
- [ArjanCodes (YouTube)](https://www.youtube.com/@ArjanCodes)

### الاختبار باستخدام pytest

كتابة اختبارات الوحدة (unit tests) واختبارات التكامل (integration tests) لكود التعلّم الآلي.

- [pytest official docs](https://docs.pytest.org/)
- ["Python Testing with pytest" book](https://pragprog.com/titles/bopytest2/python-testing-with-pytest-second-edition/)

> **مشروع المرحلة 1**
>
> خذ نموذج المرحلة 0، وغلّفه بـ FastAPI، وضعه في حاوية Docker، واكتب له اختبارات، وارفعه على GitHub.

---

## المرحلة 2 — جوهر MLOps (الشهر 4-5)

إن أخذت شيئًا واحدًا فقط من هذه الخريطة كلها، فخذ هذا: 🎯 **MLOps Zoomcamp من DataTalks.Club**، وهي دورة مجانية بالكامل على GitHub تغطي تتبّع التجارب، والتنسيق (orchestration)، والنشر، والمراقبة، مع مشاريع عملية ومجتمع نشط على Slack.

- [MLOps Zoomcamp GitHub](https://github.com/DataTalksClub/mlops-zoomcamp)
- [MLOps Zoomcamp YouTube playlist](https://www.youtube.com/playlist?list=PL3MmuxUbc_hIUISrluw_A7wDSmfOhErJK)
- [DataTalks.Club Slack](https://datatalks.club/slack.html)

خلال المرحلة 2، ستغطي ما يلي.

### إدارة إصدارات البيانات — DVC

مثل Git لكن لمجموعات البيانات والنماذج الكبيرة. ابدأ بقناة DVC الرسمية على YouTube والدروس التفاعلية على dvc.org.

- [DVC official site](https://dvc.org/)
- [DVC YouTube channel](https://www.youtube.com/channel/UC37rp97Go-xIX3aNFVHhXfQ)

### تتبّع التجارب — MLflow

تتبّع كل تجربة، وقارن بين التشغيلات، وأدر إصدارات النماذج.

- [MLflow official docs](https://mlflow.org/docs/latest/index.html)
- [freeCodeCamp's MLOps course (6 hours)](https://www.youtube.com/watch?v=-dJPoLm_gtE)

### التنسيق — Apache Airflow

جدولة خطوط البيانات وخطوط التعلّم الآلي وتنسيقها. Marc Lamberti هو خبير Airflow الأول، ودورته المكثّفة المجانية (4 ساعات) تغطي كل ما تحتاجه، كما أن Airflow Academy من Astronomer مجانية وتمنح شهادة.

- [Marc Lamberti's YouTube (Data with Marc)](https://www.youtube.com/@MarcLamberti)
- [Airflow official docs](https://airflow.apache.org/docs/)
- [Astronomer Academy (free Airflow certification)](https://academy.astronomer.io/)

### تقديم النماذج — FastAPI و BentoML

ابنِ واجهات API للاستدلال جاهزة لبيئة الإنتاج.

- [BentoML docs](https://docs.bentoml.com/)
- [BentoML GitHub](https://github.com/bentoml/BentoML)

### CI/CD — GitHub Actions

أتمتة خطوط الاختبار والبناء والنشر.

- [GitHub Actions docs](https://docs.github.com/en/actions)
- [GitHub Actions YouTube tutorial (TechWorld with Nana)](https://www.youtube.com/watch?v=R8_veQiYBjI)

### جوهرة مفتوحة المصدر إضافية

"Made With ML" من Goku Mohandas: أكثر من 35 ألف نجمة، ودورة MLOps كاملة مع الكود، ومجانية.

- ["Made With ML" (GitHub)](https://github.com/GokuMohandas/Made-With-ML)
- [Made With ML website](https://madewithml.com/)

---

## المرحلة 3 — أساسيات الحوسبة السحابية (الشهر 6)

اختر مزوّدًا سحابيًا واحدًا فقط في البداية. لا تحاول تعلّم ثلاثة في وقت واحد.

### AWS — الأكثر انتشارًا في منطقة الشرق الأوسط وشمال أفريقيا (خاصة السعودية والإمارات)

- [freeCodeCamp's AWS Cloud Practitioner (14 hours)](https://www.youtube.com/watch?v=NhDYbskXRgc)
- [AWS Skill Builder (free tier)](https://skillbuilder.aws/)

### GCP — أفضل خدمات التعلّم الآلي (Vertex AI و BigQuery ML)

- [Google Cloud Skills Boost (free labs after sign-up)](https://www.cloudskillsboost.google/)

### Azure — شائع في الشركات الكبرى

- [Microsoft Learn](https://learn.microsoft.com/en-us/training/azure/)

ركّز على التخزين الكائني (S3/GCS)، والحوسبة (EC2/Compute Engine)، وخدمات الحاويات، والخدمات الخاصة بالتعلّم الآلي (SageMaker/Vertex AI).

---

## المرحلة 4 — أساسيات المراقبة (الشهر 7)

### Evidently AI

مجموعة أدوات مفتوحة المصدر لرصد انحراف البيانات (data drift) ومراقبة النماذج. قناتهم على YouTube فيها ورش عمل كاملة.

- [Evidently AI site](https://www.evidentlyai.com/)
- [Evidently AI YouTube](https://www.youtube.com/@evidentlyai)
- [Evidently AI GitHub](https://github.com/evidentlyai/evidently)

### Prometheus و Grafana

المعيار المعتمد لمراقبة البنية التحتية. وقناة TechWorld with Nana فيها دروس رائعة هنا أيضًا.

- [Prometheus docs](https://prometheus.io/docs/)
- [Grafana docs](https://grafana.com/docs/)

---

## قنوات YouTube يجب أن تشترك فيها

### MLOps وهندسة التعلّم الآلي

- [DataTalks.Club](https://www.youtube.com/@DataTalksClub)
- [MLOps Community](https://www.youtube.com/c/MLOpscommunity)
- [DeepLearning.AI](https://www.youtube.com/@Deeplearningai)

### أدوات DevOps

- [TechWorld with Nana](https://www.youtube.com/@TechWorldwithNana)
- [KodeKloud](https://www.youtube.com/@KodeKloud)

### الحدس في التعلّم الآلي

- [StatQuest with Josh Starmer](https://www.youtube.com/@statquest)
- [3Blue1Brown](https://www.youtube.com/@3blue1brown)

## نشرات ومدوّنات مجانية

- [The Batch (Andrew Ng)](https://www.deeplearning.ai/the-batch/)
- [MLOps Community newsletter](https://mlops.community/)
- [Hugging Face blog](https://huggingface.co/blog)
- [Sebastian Raschka's "Ahead of AI"](https://magazine.sebastianraschka.com/)

## نصيحتي الصادقة من تجربتي الشخصية

- **ابنِ مشاريع، ولا تكتفِ بمشاهدة الفيديوهات.** أنهِ كل مرحلة بمشروع على GitHub. ملف أعمالك أهم من أي شهادة.
- **ساهم في المشاريع المفتوحة المصدر.** طلب دمج واحد مقبول في MLflow أو Evidently نقطة قوية في سيرتك الذاتية.
- **انضم إلى المجتمعات.** MLOps Community على Slack، و Hugging Face على Discord، وبالطبع مجتمع MLOps MENA الذي نبنيه معًا.
- **اكتب عمّا تتعلّمه.** على LinkedIn أو Medium. الكتابة ترسّخ المعرفة وتبني علامتك الشخصية.
- **لا تستعجل في الأساسيات.** الأدوات تتغيّر، والمفاهيم تبقى.
