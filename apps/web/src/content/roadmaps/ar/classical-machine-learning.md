---
source: "ae6204ae37b18c13"
---

الخريطة التي كنت سأعطيها لأي شخص يبدأ التعلّم الآلي من الصفر، مبنية حول فيديوهات YouTube قصيرة ومجانية: فيديو أو اثنان لكل مرحلة، معظمها من StatQuest و freeCodeCamp، مع بعض محاضرات Andrew Ng في Stanford CS229 حيث تحتاج إلى رياضيات أعمق.

للطلاب والخرّيجين الجدد ومهندسي البرمجيات ومحلّلي البيانات الذين يريدون أساسًا متينًا في التعلّم الآلي. المدة الواقعية: 8 أسابيع بمعدّل 25–30 ساعة أسبوعيًا.

## المرحلة 0 — Python والبرمجة كائنية التوجّه (الأسبوع 1)

كل ما يأتي بعد ذلك كود، لذلك تأتي هذه أولًا.

### أساسيات Python والبرمجة كائنية التوجّه

أنواع البيانات، والدوال، والـ comprehensions، والملفات، والأصناف (classes)، والوراثة، والـ dunder methods، والبيئات الافتراضية.

- [Programming with Mosh, Python for Beginners, 1 hour](https://www.youtube.com/results?search_query=Programming+with+Mosh+Python+Tutorial+for+Beginners+Learn+Python+in+1+Hour)
- [Corey Schafer, Python OOP Tutorial 1: Classes and Instances](https://www.youtube.com/results?search_query=Corey+Schafer+Python+OOP+Tutorial+1+Classes+and+Instances)

### أساسيات الرياضيات (بالتوازي)

المتّجهات، والمصفوفات، والضرب النقطي، والمشتقّات، والمشتقّات الجزئية، وقاعدة السلسلة. التدرّجات (gradients) والتنظيم (regularization) و SVM و PCA كلها تعتمد على هذه المفاهيم.

> **مشروع المرحلة 0**
>
> اكتب حزمة Python صغيرة فيها أصناف (مثلًا صنف Dataset فيه الدوال mean() و std() و normalize())، وجهّزها داخل بيئة افتراضية، وأضف لها ملف README.

---

## المرحلة 1 — Git و GitHub (الأسبوع 1)

كل مشروع في هذه الخريطة يعيش في مستودع. تعلّم طريقة العمل مرة واحدة، ومبكرًا، واستخدمها في كل ما يأتي بعد ذلك.

### أساسيات إدارة الإصدارات

المستودعات، والتجهيز (staging) والـ commits، وعرض السجلّ، والتراجع عن التغييرات، والفروع والدمج، والمستودعات البعيدة (remotes)، وطلبات الدمج، وملف .gitignore، وكتابة رسائل commit واضحة.

- [freeCodeCamp, Git and GitHub for Beginners, Crash Course (1 hour)](https://www.youtube.com/watch?v=RGOj5yH7evk)

> **مشروع المرحلة 1**
>
> ضع حزمة المرحلة 0 تحت إدارة الإصدارات. اعمل commits صغيرة برسائل واضحة، وأضف ملف .gitignore، واعمل على فرع مخصّص لميزة، وافتح طلب دمج وادمجه، ثم ارفع المستودع على GitHub مع ملف README.

---

## المرحلة 2 — مبادئ البرمجيات: SOLID وأنماط التصميم (الأسبوع 2)

كود التعلّم الآلي الذي لا يعمل إلا داخل notebook لا يصمد عند العمل مع فريق. تعلّمك هذه المرحلة كيف تنظّم الكود ليبقى مقروءًا وقابلًا للاختبار وسهل التعديل.

### مبادئ SOLID

مبدأ المسؤولية الواحدة (Single Responsibility)، ومبدأ المفتوح/المغلق (Open/Closed)، ومبدأ استبدال Liskov، ومبدأ فصل الواجهات (Interface Segregation)، ومبدأ عكس الاعتماديات (Dependency Inversion). وأيضًا: تفضيل التركيب على الوراثة، ومبدأ DRY، وإبقاء الأصناف صغيرة وضعيفة الارتباط.

### أنماط التصميم (Design patterns)

الأنماط الإنشائية (Factory و Singleton و Builder)، والهيكلية (Adapter و Decorator و Facade)، والسلوكية (Strategy و Observer و Template Method). يظهر نمطا Strategy و Factory باستمرار في كود التعلّم الآلي، مثلًا عند تبديل النماذج أو أدوات المعالجة المسبقة خلف واجهة واحدة، وهكذا صُمّمت الـ estimators والـ pipelines في scikit-learn.

- [ArjanCodes, SOLID principles in Python](https://www.youtube.com/results?search_query=ArjanCodes+SOLID+principles+in+Python)

> **مشروع المرحلة 2**
>
> أعد هيكلة حزمة المرحلة 0. طبّق كل مبدأ من مبادئ SOLID مرة واحدة على الأقل، واذكر أين في قسم قصير من ملف README. ثم طبّق نمطين، مثلًا Strategy لأدوات تطبيع قابلة للتبديل (z-score و min-max)، و Factory يبني واحدة منها من نص إعدادات.

---

## المرحلة 3 — الاحتمالات والإحصاء (الأسبوع 2-3)

الإحصاء الوصفي، والتوزيعات، والاحتمال الشرطي، ونظرية Bayes، ونظرية النهاية المركزية (CLT)، واختبار الفرضيات، وقيم p، وفترات الثقة، والارتباط. تحتاج إلى هذا في Naive Bayes ومقاييس التقييم وكل سؤال من نوع "هل هذه النتيجة حقيقية؟".

- [StatQuest, The Main Ideas behind Probability Distributions](https://www.youtube.com/results?search_query=StatQuest+The+Main+Ideas+behind+Probability+Distributions)
- [StatQuest, Hypothesis Testing and The Null Hypothesis](https://www.youtube.com/results?search_query=StatQuest+Hypothesis+Testing+and+The+Null+Hypothesis)

> **مشروع المرحلة 3**
>
> خذ مجموعة بيانات حقيقية، واحسب الإحصاءات الوصفية، وارسم التوزيعات، ونفّذ اختبار فرضية واحدًا في Python. اكتب notebook قصيرًا يشرح استنتاجك.

---

## المرحلة 4 — جمع البيانات من الويب وتجهيزها (الأسبوع 3)

معظم وقت التعلّم الآلي الحقيقي يذهب هنا، لا في النماذج.

### جمع البيانات من الويب (Web scraping)

أساسيات requests و BeautifulSoup و Selenium.

### NumPy و Pandas والتمثيل البصري

### التنظيف والتحليل الاستكشافي (EDA) وهندسة الخصائص

القيم المفقودة، والقيم الشاذّة، والترميز (encoding)، والتحجيم (scaling)، وإنشاء الخصائص.

- [freeCodeCamp, Web Scraping with Python and Beautiful Soup, crash course (1 hour)](https://www.youtube.com/watch?v=XVv6mJpFOb0)
- [Keith Galli, Complete Python Pandas Data Science Tutorial (1 hour)](https://www.youtube.com/results?search_query=Keith+Galli+Complete+Python+Pandas+Data+Science+Tutorial)

> **مشروع المرحلة 4**
>
> اجمع مجموعة بيانات بنفسك (وظائف، أو منتجات، أو أخبار)، ونظّفها، ونفّذ عليها تحليلًا استكشافيًا، واحفظ النتيجة كملف CSV نظيف في مستودع على GitHub.

---

## المرحلة 5 — نظرة عامة على التعلّم الآلي (الأسبوع 4)

قبل أي خوارزمية، تعلّم كيف يُمارَس التعلّم الآلي بشكل صحيح. أنواع التعلّم الآلي، وتقسيم البيانات إلى train/validation/test، والإفراط في التخصيص وقصور التخصيص (overfitting و underfitting)، والتحيّز والتباين (bias-variance)، والتحقّق المتقاطع (cross-validation)، وطريقة العمل في scikit-learn والـ pipelines.

> إن أخذت شيئًا واحدًا فقط من هذه المرحلة، فخذ هذا: التحيّز والتباين والتحقّق المتقاطع. كل المراحل اللاحقة تعتمد عليهما.

- [StatQuest, Machine Learning Fundamentals: Bias and Variance](https://www.youtube.com/results?search_query=StatQuest+Machine+Learning+Fundamentals+Bias+and+Variance)
- [StatQuest, Machine Learning Fundamentals: Cross Validation](https://www.youtube.com/results?search_query=StatQuest+Machine+Learning+Fundamentals+Cross+Validation)

> **مشروع المرحلة 5**
>
> درّب نموذجك الأول بتقسيم train/test سليم وتحقّق متقاطع، داخل Pipeline من scikit-learn.

---

## المرحلة 6 — التعلّم الخاضع للإشراف: الانحدار (الأسبوع 4-5)

### الانحدار الخطي (Linear Regression)

الانحدار البسيط والمتعدّد، ودالة التكلفة، والانحدار متعدّد الحدود، و MSE و RMSE و MAE و R².

### الانحدار التدرّجي (Gradient Descent)

بأنواعه: Batch و Stochastic و Mini-batch. هذه هي الفكرة التي يقوم عليها تدريب معظم نماذج التعلّم الآلي.

### التنظيم: Ridge و Lasso و Elastic Net

كيف تحارب الإفراط في التخصيص وتختار الخصائص.

- [Andrew Ng, Stanford CS229, Lecture 2: Linear Regression and Gradient Descent (78 min)](https://www.youtube.com/watch?v=4b4MUYve_U8)
- [StatQuest, Ridge vs Lasso Regression, Visualized](https://www.youtube.com/results?search_query=StatQuest+Ridge+vs+Lasso+Regression+Visualized)

> **مشروع المرحلة 6**
>
> تنبّأ بأسعار المنازل. طبّق الانحدار التدرّجي من الصفر باستخدام NumPy، ثم قارنه بنماذج Linear و Ridge و Lasso و ElasticNet في scikit-learn.

---

## المرحلة 7 — التعلّم الخاضع للإشراف: التصنيف (الأسبوع 5-6)

الترتيب المقترح من الأسهل إلى الأصعب: المقاييس ← KNN ← Logistic Regression ← Naive Bayes ← Decision Trees ← SVM.

### مقاييس التقييم

مصفوفة الالتباس (confusion matrix)، والدقة (precision)، والاستدعاء (recall)، و F1، و ROC-AUC، ومنحنى PR، وعدم توازن الفئات.

### KNN و Logistic Regression و Naive Bayes و Decision Trees و SVM

- [StatQuest, Machine Learning Fundamentals: The Confusion Matrix](https://www.youtube.com/results?search_query=StatQuest+Machine+Learning+Fundamentals+The+Confusion+Matrix)
- [StatQuest, ROC and AUC, Clearly Explained](https://www.youtube.com/results?search_query=StatQuest+ROC+and+AUC+Clearly+Explained)
- [StatQuest, K-nearest neighbors, Clearly Explained](https://www.youtube.com/results?search_query=StatQuest+K-nearest+neighbors+Clearly+Explained)
- [Andrew Ng, Stanford CS229, Lecture 3: Locally Weighted and Logistic Regression (80 min)](https://www.youtube.com/watch?v=het9HFqo1TQ)
- [Andrew Ng, Stanford CS229, Lecture 5: GDA and Naive Bayes (79 min)](https://www.youtube.com/watch?v=nt63k3bfXS0)
- [Andrew Ng, Stanford CS229, Lecture 10: Decision Trees and Ensemble Methods (81 min, decision trees part)](https://www.youtube.com/watch?v=wr9gUr-eWdA)
- [Andrew Ng, Stanford CS229, Lecture 6: Support Vector Machines (81 min)](https://www.youtube.com/watch?v=lDwow4aOrtg)
- [Andrew Ng, Stanford CS229, Lecture 7: Kernels (80 min, optional, SVM kernels in depth)](https://www.youtube.com/watch?v=8NYoQiRANpg)

> **مشروع المرحلة 7**
>
> ابنِ نموذج تصنيف (Titanic أو التنبّؤ بتسرّب العملاء). قارن الخوارزميات الست كلها بالتحقّق المتقاطع نفسه، وبرّر اختيارك الأفضل بالمقياس المناسب، لا بالدقة (accuracy) وحدها.

---

## المرحلة 8 — النماذج التجميعية (Ensemble Models) (الأسبوع 6)

Bagging و Random Forest و AdaBoost و Gradient Boosting و XGBoost/LightGBM والتصويت (voting) والتكديس (stacking). على البيانات الجدولية، كثيرًا ما تتفوّق هذه النماذج على كل ما سواها.

- [Andrew Ng, Stanford CS229, Lecture 10: Decision Trees and Ensemble Methods (81 min, bagging and boosting part)](https://www.youtube.com/watch?v=wr9gUr-eWdA)
- [StatQuest, XGBoost Part 1 (of 4): Regression](https://www.youtube.com/results?search_query=StatQuest+XGBoost+Part+1+of+4+Regression)

> **مشروع المرحلة 8**
>
> خذ مجموعة بيانات المرحلة 7 وتفوّق على أفضل نموذج منفرد لديك بنموذج تجميعي مضبوط. اذكر مقدار التحسّن بصدق باستخدام التحقّق المتقاطع.

---

## المرحلة 9 — التجميع (Clustering): الصارم والمرن (الأسبوع 7)

### التجميع الصارم (Hard clustering)

K-Means (طريقة المرفق elbow ومعامل silhouette)، والتجميع الهرمي (المخطّطات الشجرية dendrograms وطرق الربط linkage)، و DBSCAN.

### التجميع المرن (Soft clustering)

نماذج الخليط الغاوسي (Gaussian Mixture Models)، وخوارزمية Expectation-Maximization، و fuzzy C-means، واختيار عدد المكوّنات باستخدام BIC/AIC.

- [Andrew Ng, Stanford CS229, Lecture 13: Expectation-Maximization Algorithms (80 min, Gaussian mixtures, soft clustering)](https://www.youtube.com/watch?v=rVfZHWTwXSA)
- [StatQuest, K-means clustering (8 min)](https://www.youtube.com/watch?v=4b5d3muPQmA)
- [StatQuest, Hierarchical Clustering](https://www.youtube.com/results?search_query=StatQuest+Hierarchical+Clustering)
- [StatQuest, Clustering with DBSCAN, Clearly Explained](https://www.youtube.com/results?search_query=StatQuest+Clustering+with+DBSCAN+Clearly+Explained)

> **مشروع المرحلة 9**
>
> تقسيم العملاء إلى شرائح (مجموعة بيانات Mall Customers). نفّذ K-Means و DBSCAN و GMM على البيانات نفسها، واشرح الفرق بين الإسناد الصارم والإسناد المرن.

---

## المرحلة 10 — تقليل الأبعاد (الأسبوع 7)

لعنة الأبعاد (curse of dimensionality)، و PCA، و LDA، و t-SNE (و UMAP كإضافة).

- [Andrew Ng, Stanford CS229, Lecture 14: EM Algorithm and Factor Analysis (80 min, dimensionality reduction)](https://www.youtube.com/watch?v=tw6cmL5STuY)
- [Andrew Ng, Stanford CS229, Lecture 16: Independent Component Analysis and RL (78 min, watch the ICA part)](https://www.youtube.com/watch?v=YQA9lLdLig8)
- [StatQuest, PCA main ideas in only 5 minutes](https://www.youtube.com/watch?v=HMOI_lkzW08)
- [StatQuest, t-SNE, Clearly Explained](https://www.youtube.com/results?search_query=StatQuest+t-SNE+Clearly+Explained)
- [StatQuest, Linear Discriminant Analysis (LDA) clearly explained](https://www.youtube.com/results?search_query=StatQuest+Linear+Discriminant+Analysis+LDA+clearly+explained)

*نصيحة: طبّق PCA قبل التجميع، ثم عُد إلى المرحلة 9 وانظر ما الذي يتغيّر.*

> **مشروع المرحلة 10**
>
> اعرض مجموعة بيانات عالية الأبعاد (MNIST أو Wine) في بُعدين باستخدام PCA و t-SNE، ثم قارن جودة التجميع قبل تقليل الأبعاد وبعده.

---

## المشروع الختامي

اختر مجموعة بيانات جدولية (مثلًا من Kaggle)، ثم اجمع كل ما تعلّمته: اجمع البيانات أو نزّلها، ونظّفها، ونفّذ التحليل الاستكشافي، وقارن النماذج بالتحقّق المتقاطع، وأضف خطوة تجميع أو تقليل أبعاد. انشره على GitHub مع ملف README واضح وسجلّ commits نظيف.

## قنواتك الأساسية

- [StatQuest with Josh Starmer](https://www.youtube.com/@statquest)
- [freeCodeCamp.org](https://www.youtube.com/@freecodecamp)
- [Andrew Ng, Stanford CS229 (Autumn 2018), full playlist](https://www.youtube.com/playlist?list=PLoROMvodv4rMiGQp3WXShtMGgzqpfVfbU)
