---
source: "f1a54f0548c79c2e"
---

أربع وحدات، كل منها مبنية من مراحل قصيرة، في كل مرحلة مشروع تسلّمه وقائمة مهام تتابع بها تقدّمك. في كل مرحلة مصادر عالية المستوى من Andrew Ng و DeepLearning.AI لبناء الحدس والتطبيق العملي، إلى جانب مصادر أعمق (محاضرات وأوراق بحثية وكتب) للرياضيات والتفاصيل. كل وحدة مبنية على ما قبلها، لذلك اتبع الترتيب.

للطلاب والمهندسين الذين يعرفون التعلّم الآلي الكلاسيكي بالفعل ويريدون التعمّق في الذكاء الاصطناعي الحديث. المدة الواقعية: نحو 8 أشهر بمعدّل ساعتين يوميًا (~430 ساعة).

## الوحدة 1 — أساسيات التعلّم العميق

## المرحلة 1 — الرياضيات للشبكات العصبية (الأسبوع 1 · ~10 ساعات)

الجبر الخطي (المتّجهات والمصفوفات والـ tensors)، والتفاضل (المشتقّات الجزئية وقاعدة السلسلة ومصفوفات Jacobian)، والاحتمالات (التوزيعات، وتقدير الإمكان الأعظم MLE، والإنتروبيا التقاطعية cross-entropy، وتباعد KL). تعلّم ما يكفي فقط لتشتقّ خوارزمية الانتشار العكسي (backpropagation) يدويًا.

**فهم عالي المستوى** (Andrew Ng و DeepLearning.AI: الحدس، والصورة الكبيرة، والتطبيق العملي)

- [DeepLearning.AI, Mathematics for Machine Learning and Data Science Specialization](https://www.coursera.org/specializations/mathematics-for-machine-learning-and-data-science)
- [Andrew Ng, ML Specialization, Course 1 Weeks 1-2 (derivatives, gradient intuition, vectorization)](https://www.coursera.org/specializations/machine-learning-introduction)

**فهم أعمق** (محاضرات وأوراق بحثية وكتب: الرياضيات وتفاصيل التنفيذ)

- [3Blue1Brown, Neural Networks series](https://www.3blue1brown.com/topics/neural-networks)
- [Mathematics for Machine Learning (free book)](https://mml-book.com)

> **مشروع المرحلة 1**
>
> اشتقّ التدرّجات لشبكة من طبقتين على الورق، ثم تحقّق منها عدديًا باستخدام الفروق المحدودة (finite differences).

## المرحلة 2 — البيرسبترون والشبكات الأمامية (FFNN) (الأسبوع 2-4 · ~32 ساعة)

الخلايا العصبية، ودوال التنشيط (ReLU و sigmoid و tanh و softmax)، والتمرير الأمامي، ودوال الخسارة، والانتشار العكسي، وتهيئة الأوزان.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 1: Neural Networks and Deep Learning](https://www.coursera.org/learn/neural-networks-deep-learning)
- [Andrew Ng, ML Specialization, Course 2 Weeks 1-2 (neural networks, activations, training)](https://www.coursera.org/specializations/machine-learning-introduction)
- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate (networks, CNNs, transfer learning, transformers, diffusion, ONNX and quantization)](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Andrej Karpathy, Neural Networks: Zero to Hero (micrograd, makemore)](https://karpathy.ai/zero-to-hero.html)
- [Dive into Deep Learning (free interactive book)](https://d2l.ai)

> **مشروع المرحلة 2**
>
> ابنِ شبكة FFNN باستخدام NumPy فقط ودرّبها على MNIST. ثم أعد بناءها بـ PyTorch.

## المرحلة 3 — التحسين والتنظيم (الأسبوع 4-5 · ~18 ساعة)

SGD، والزخم (momentum)، و RMSprop، و Adam/AdamW، وجداول معدّل التعلّم، والتطبيع على مستوى الدفعة والطبقة (batch و layer normalization)، والإسقاط (dropout)، واضمحلال الأوزان (weight decay)، وتلاشي التدرّجات وانفجارها.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 2: Improving Deep Neural Networks (optimizers, regularization, batch norm)](https://www.coursera.org/learn/deep-neural-network)

**فهم أعمق**

- [Dive into Deep Learning (free interactive book)](https://d2l.ai)
- [Karpathy, A Recipe for Training Neural Networks](https://karpathy.github.io/2019/04/25/recipe/)

> **مشروع المرحلة 3**
>
> قارن بين خوارزميات التحسين وأساليب التنظيم على النموذج نفسه وارسم منحنيات الخسارة.

## المرحلة 4 — الشبكات العصبية الالتفافية (CNN) (الأسبوع 5-7 · ~22 ساعة)

رياضيات الالتفاف والتجميع (pooling)، ومجالات الاستقبال (receptive fields)، والحشو (padding) والخطوة (stride). المعماريات وتنويعاتها: LeNet و AlexNet و VGG و Inception و ResNet و DenseNet و MobileNet و EfficientNet.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 4: Convolutional Neural Networks](https://www.coursera.org/learn/convolutional-neural-networks)
- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Stanford CS231n, Deep Learning for Computer Vision](https://cs231n.stanford.edu)
- [Dive into Deep Learning (free interactive book)](https://d2l.ai)

> **مشروع المرحلة 4**
>
> طبّق ResNet من الصفر بـ PyTorch ودرّبها على CIFAR-10.

## المرحلة 5 — الشبكات العصبية التكرارية (RNN) وتنويعاتها (الأسبوع 7-9 · ~20 ساعة)

RNN الأساسية، والانتشار العكسي عبر الزمن، و LSTM، و GRU، والشبكات التكرارية ثنائية الاتجاه والمكدّسة، ونماذج seq2seq بمشفّر وفاكّ تشفير (encoder-decoder)، وآليتا الانتباه Bahdanau و Luong.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 5: Sequence Models (RNN, LSTM, GRU, attention)](https://www.coursera.org/learn/nlp-sequence-models)

**فهم أعمق**

- [Colah, Understanding LSTM Networks](https://colah.github.io/posts/2015-08-Understanding-LSTMs/)
- [Stanford CS224n, NLP with Deep Learning](https://web.stanford.edu/class/cs224n/)

> **مشروع المرحلة 5**
>
> درّب نموذج لغة على مستوى الحروف باستخدام LSTM، ثم باستخدام GRU، وقارن بينهما.

---

## الوحدة 2 — معالجة اللغات الطبيعية ونماذج LLM

## المرحلة 6 — معالجة النصوص والتضمينات (الأسبوع 10-11 · ~16 ساعة)

التقطيع إلى tokens (BPE و WordPiece)، و TF-IDF، و Word2Vec، و GloVe، و FastText، ونماذج أساسية مرجعية لتصنيف النصوص.

**فهم عالي المستوى**

- [DeepLearning.AI, Natural Language Processing Specialization (Courses 1-2: classification, embeddings)](https://www.coursera.org/specializations/natural-language-processing)

**فهم أعمق**

- [Stanford CS224n, NLP with Deep Learning](https://web.stanford.edu/class/cs224n/)
- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course)

> **مشروع المرحلة 6**
>
> درّب تضمينات للكلمات على مجموعة نصوص، وابنِ فوقها نموذجًا لتصنيف النصوص.

## المرحلة 7 — الانتباه والـ Transformer (الأسبوع 11-12 · ~20 ساعة)

الانتباه الذاتي (self-attention)، والانتباه متعدّد الرؤوس، وترميز المواضع (positional encodings)، ومعماريات المشفّر، وفاكّ التشفير، والمشفّر مع فاكّ التشفير.

**فهم عالي المستوى**

- [DeepLearning.AI, NLP Specialization, Course 4: Attention Models (transformers, translation, QA)](https://www.coursera.org/learn/attention-models-in-nlp)
- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Jay Alammar, The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/)
- [Karpathy, Let's build GPT from scratch](https://www.youtube.com/watch?v=kCc8FmEb1nY)
- [Paper: Attention Is All You Need](https://arxiv.org/abs/1706.03762)

> **مشروع المرحلة 7**
>
> ابنِ نموذج mini-GPT من الصفر ودرّبه على مجموعة نصوص صغيرة.

## المرحلة 8 — نماذج اللغة المدرّبة مسبقًا (الأسبوع 13-14 · ~20 ساعة)

BERT و RoBERTa و GPT و T5 و BART. الضبط الدقيق باستخدام Hugging Face Transformers وواجهة Trainer API.

**فهم عالي المستوى**

- [DeepLearning.AI, Generative AI with LLMs](https://www.coursera.org/learn/generative-ai-with-llms)

**فهم أعمق**

- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course)
- [Stanford CS224n, NLP with Deep Learning](https://web.stanford.edu/class/cs224n/)

> **مشروع المرحلة 8**
>
> اضبط نموذجًا من عائلة BERT (وللعربية جرّب AraBERT) للتصنيف أو للتعرّف على الكيانات المسمّاة (NER)، وقدّم مقاييس سليمة.

## المرحلة 9 — الترجمة الآلية والإجابة عن الأسئلة (الأسبوع 14-16 · ~22 ساعة)

الترجمة باستخدام الـ transformers (MarianMT و NLLB و mBART) ومقاييسها (BLEU و chrF و COMET). الإجابة الاستخراجية عن الأسئلة على SQuAD، والإجابة التوليدية، والإجابة عن الأسئلة في المجال المفتوح.

**فهم عالي المستوى**

- [DeepLearning.AI, NLP Specialization, Course 4: Attention Models (transformers, translation, QA)](https://www.coursera.org/learn/attention-models-in-nlp)

**فهم أعمق**

- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course)
- [Stanford CS224n, NLP with Deep Learning](https://web.stanford.edu/class/cs224n/)

> **مشروع المرحلة 9**
>
> ابنِ مترجمًا من الإنجليزية إلى العربية ونموذجًا استخراجيًا للإجابة عن الأسئلة، وقيّم الاثنين.

## المرحلة 10 — النماذج اللغوية الكبيرة (LLMs) (الأسبوع 16-18 · ~30 ساعة)

التدريب المسبق وقوانين التوسّع (scaling laws)، والضبط بالتعليمات، و RLHF و DPO، والضبط الدقيق الموفّر للمعاملات (LoRA و QLoRA)، والتكميم، وأساليب كتابة الـ prompts، وتقييم نماذج LLM.

**فهم عالي المستوى**

- [DeepLearning.AI, Generative AI with LLMs](https://www.coursera.org/learn/generative-ai-with-llms)
- [DeepLearning.AI, Finetuning Large Language Models](https://www.deeplearning.ai/short-courses/finetuning-large-language-models/)
- [DeepLearning.AI, Quantization Fundamentals with Hugging Face](https://www.deeplearning.ai/short-courses/quantization-fundamentals-with-hugging-face/)

**فهم أعمق**

- [Stanford CS336, Language Modeling from Scratch](https://stanford-cs336.github.io/spring2025/)
- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course)

> **مشروع المرحلة 10**
>
> اضبط نموذجًا مفتوحًا باستخدام QLoRA على مجموعة بيانات خاصة بك، وقارنه بالنموذج الأساسي.

## المرحلة 11 — أنظمة RAG (الأسبوع 18-19 · ~20 ساعة)

التضمينات وقواعد البيانات المتّجهية، واستراتيجيات التقسيم (chunking)، والبحث الهجين، ونماذج إعادة الترتيب (rerankers)، وإعادة صياغة الاستعلامات، وتقييم RAG (الأمانة للمصدر faithfulness، واستدعاء السياق context recall)، ومقدّمة إلى الوكلاء واستخدام الأدوات.

**فهم عالي المستوى**

- [DeepLearning.AI, Retrieval Augmented Generation (RAG)](https://www.deeplearning.ai/courses/retrieval-augmented-generation-rag/)
- [DeepLearning.AI, Advanced Retrieval for AI with Chroma](https://www.deeplearning.ai/short-courses/advanced-retrieval-for-ai/)

**فهم أعمق**

- [Paper: Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401)
- [Ragas documentation (RAG evaluation)](https://docs.ragas.io)

> **مشروع المرحلة 11**
>
> ابنِ تطبيق RAG متكاملًا على مجموعة مستندات حقيقية وانشر تقرير تقييم له.

---

## الوحدة 3 — الرؤية الحاسوبية

## المرحلة 12 — أساسيات الصور والرؤية الحاسوبية الكلاسيكية (الأسبوع 20 · ~10 ساعات)

البكسلات، وفضاءات الألوان، والترشيح (filtering)، والحواف، والمدرّجات التكرارية (histograms)، واكتشاف السمات (SIFT و ORB)، و OpenCV.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 4: Convolutional Neural Networks](https://www.coursera.org/learn/convolutional-neural-networks)

**فهم أعمق**

- [OpenCV Python tutorials](https://docs.opencv.org/4.x/d6/d00/tutorial_py_root.html)
- [Hugging Face Computer Vision Course](https://huggingface.co/learn/computer-vision-course)

> **مشروع المرحلة 12**
>
> ابنِ ماسحًا ضوئيًا للمستندات باستخدام اكتشاف الحواف وتحويل المنظور (perspective transform).

## المرحلة 13 — تصنيف الصور ونقل التعلّم (الأسبوع 21 · ~10 ساعات)

زيادة البيانات (data augmentation)، والضبط الدقيق لنماذج أساسية مدرّبة مسبقًا (backbones)، وعدم توازن الفئات، و Grad-CAM لقابلية التفسير.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 4: Convolutional Neural Networks](https://www.coursera.org/learn/convolutional-neural-networks)
- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Stanford CS231n, Deep Learning for Computer Vision](https://cs231n.stanford.edu)
- [fast.ai, Practical Deep Learning](https://course.fast.ai)

> **مشروع المرحلة 13**
>
> اضبط نموذج تصنيف مدرّبًا مسبقًا على مجموعة بيانات خاصة بك، وأضف تمثيلات Grad-CAM البصرية.

## المرحلة 14 — اكتشاف الأجسام (الأسبوع 22-23 · ~22 ساعة)

IoU و NMS و mAP. المكتشفات ذات المرحلتين (عائلة R-CNN)، والمكتشفات ذات المرحلة الواحدة (SSD و YOLO)، و DETR.

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 4: Convolutional Neural Networks](https://www.coursera.org/learn/convolutional-neural-networks)
- [DeepLearning.AI, Advanced Computer Vision with TensorFlow (detection, segmentation, interpretability)](https://www.coursera.org/learn/advanced-computer-vision-with-tensorflow)

**فهم أعمق**

- [Stanford CS231n, Deep Learning for Computer Vision](https://cs231n.stanford.edu)
- [Ultralytics YOLO documentation (detection, tracking, export)](https://docs.ultralytics.com)
- [Paper: You Only Look Once (YOLO)](https://arxiv.org/abs/1506.02640)

> **مشروع المرحلة 14**
>
> درّب مكتشف YOLO على مجموعة بيانات خاصة بك وقدّم قيمة mAP.

## المرحلة 15 — تجزئة الصور (الأسبوع 23-25 · ~16 ساعة)

التجزئة الدلالية (FCN و U-Net و DeepLab)، وتجزئة المثيلات (Mask R-CNN)، و Segment Anything (SAM).

**فهم عالي المستوى**

- [Andrew Ng, Deep Learning Specialization, Course 4: Convolutional Neural Networks](https://www.coursera.org/learn/convolutional-neural-networks)
- [DeepLearning.AI, Advanced Computer Vision with TensorFlow (detection, segmentation, interpretability)](https://www.coursera.org/learn/advanced-computer-vision-with-tensorflow)

**فهم أعمق**

- [Paper: U-Net](https://arxiv.org/abs/1505.04597)
- [Paper: Segment Anything](https://arxiv.org/abs/2304.02643)
- [Hugging Face Computer Vision Course](https://huggingface.co/learn/computer-vision-course)

> **مشروع المرحلة 15**
>
> درّب نموذج U-Net على مجموعة بيانات طبية أو من صور الأقمار الصناعية، وقارنه بـ SAM.

## المرحلة 16 — محوّلات الرؤية والتعلّم الذاتي الإشراف (الأسبوع 25-26 · ~18 ساعة)

ViT و DeiT و Swin و DINO و MAE، والتعلّم التبايني (SimCLR).

**فهم عالي المستوى**

- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Paper: An Image is Worth 16x16 Words (ViT)](https://arxiv.org/abs/2010.11929)
- [Hugging Face Computer Vision Course](https://huggingface.co/learn/computer-vision-course)

> **مشروع المرحلة 16**
>
> اضبط نموذج ViT وقارنه بنموذج ResNet الذي بنيته في الوحدة 1.

## المرحلة 17 — الفيديو والتتبّع والنشر (الأسبوع 26-28 · ~18 ساعة)

تتبّع الأجسام (DeepSORT و ByteTrack)، وتصنيف الفيديو، وتقدير الوضعيات (pose estimation)، وتصدير النماذج باستخدام ONNX و TensorRT.

**فهم عالي المستوى**

- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)
- [DeepLearning.AI, Advanced Deployment Scenarios with TensorFlow](https://www.coursera.org/learn/advanced-deployment-scenarios-tensorflow)

**فهم أعمق**

- [Ultralytics YOLO documentation (detection, tracking, export)](https://docs.ultralytics.com)
- [Hugging Face Computer Vision Course](https://huggingface.co/learn/computer-vision-course)

> **مشروع المرحلة 17**
>
> أطلق تطبيقًا للاكتشاف والتتبّع في الزمن الحقيقي بنموذج مُصدَّر.

---

## الوحدة 4 — الذكاء الاصطناعي التوليدي

## المرحلة 18 — المشفّرات التلقائية (Autoencoders) (الأسبوع 29 · ~12 ساعة)

المشفّرات التلقائية الأساسية، ومزيلة الضوضاء، والمتناثرة، ثم VAEs (الحدّ الأدنى للدليل ELBO، وحيلة إعادة المعلمة reparameterization trick، والفضاء الكامن latent space) و VQ-VAE.

**فهم عالي المستوى**

- [DeepLearning.AI, Generative Deep Learning with TensorFlow (autoencoders, VAEs, GANs)](https://www.coursera.org/learn/generative-deep-learning-with-tensorflow)

**فهم أعمق**

- [Lilian Weng, From Autoencoder to Beta-VAE](https://lilianweng.github.io/posts/2018-08-12-vae/)
- [Paper: Auto-Encoding Variational Bayes](https://arxiv.org/abs/1312.6114)
- [Stanford CS236, Deep Generative Models](https://deepgenerativemodels.github.io)

> **مشروع المرحلة 18**
>
> درّب نموذج VAE واعرض الاستيفاء في الفضاء الكامن على صور الوجوه أو MNIST.

## المرحلة 19 — الشبكات التوليدية التنافسية (GANs) (الأسبوع 30-31 · ~26 ساعة)

لعبة minimax، و DCGAN، وعدم استقرار التدريب وانهيار الأنماط (mode collapse)، و WGAN-GP، والشبكات التوليدية الشرطية، و Pix2Pix، و CycleGAN، و StyleGAN.

**فهم عالي المستوى**

- [DeepLearning.AI, Generative Adversarial Networks (GANs) Specialization](https://www.coursera.org/specializations/generative-adversarial-networks-gans)
- [DeepLearning.AI, Generative Deep Learning with TensorFlow](https://www.coursera.org/learn/generative-deep-learning-with-tensorflow)

**فهم أعمق**

- [Paper: Generative Adversarial Networks](https://arxiv.org/abs/1406.2661)
- [Lilian Weng, From GAN to WGAN](https://lilianweng.github.io/posts/2017-08-20-gan/)

> **مشروع المرحلة 19**
>
> ابنِ نموذج DCGAN، ثم وسّعه إلى شبكة توليدية شرطية أو شبكة تحويل من صورة إلى صورة.

## المرحلة 20 — نماذج الانتشار (Diffusion Models) (الأسبوع 32-33 · ~20 ساعة)

العمليتان الأمامية والعكسية، و DDPM، و DDIM، والتوجيه بلا مصنّف (classifier-free guidance)، والانتشار الكامن (Stable Diffusion)، و ControlNet و LoRA للصور.

**فهم عالي المستوى**

- [DeepLearning.AI, How Diffusion Models Work](https://www.deeplearning.ai/short-courses/how-diffusion-models-work/)
- [DeepLearning.AI, PyTorch for Deep Learning Professional Certificate](https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate)

**فهم أعمق**

- [Hugging Face Diffusion Models Course](https://huggingface.co/learn/diffusion-course)
- [Lilian Weng, What are Diffusion Models?](https://lilianweng.github.io/posts/2021-07-11-diffusion-models/)
- [Paper: Denoising Diffusion Probabilistic Models (DDPM)](https://arxiv.org/abs/2006.11239)

> **مشروع المرحلة 20**
>
> درّب نموذج DDPM صغيرًا على MNIST، ثم اضبط Stable Diffusion باستخدام LoRA.

## المرحلة 21 — الأنظمة متعدّدة الوسائط (الأسبوع 34-36 · ~28 ساعة)

CLIP والتعلّم التبايني بين الصور والنصوص، و BLIP، ونماذج الرؤية واللغة (LLaVA و Qwen-VL)، وخطوط تحويل النص إلى صورة، والكلام باستخدام Whisper، و RAG متعدّد الوسائط.

**فهم عالي المستوى**

- [DeepLearning.AI, Building Multimodal Search and RAG](https://www.deeplearning.ai/short-courses/building-multimodal-search-and-rag/)
- [DeepLearning.AI, Prompt Engineering for Vision Models](https://www.deeplearning.ai/short-courses/prompt-engineering-for-vision-models/)

**فهم أعمق**

- [Paper: Learning Transferable Visual Models (CLIP)](https://arxiv.org/abs/2103.00020)
- [Paper: Visual Instruction Tuning (LLaVA)](https://arxiv.org/abs/2304.08485)
- [Hugging Face Audio Course (Whisper and speech)](https://huggingface.co/learn/audio-course)

> **مشروع المرحلة 21**
>
> ابنِ تطبيق RAG متعدّد الوسائط يجيب عن الأسئلة من ملفات PDF تحتوي على صور.

## المرحلة 22 — المشروع الختامي (الأسبوع 36-37 · ~24 ساعة)

اجمع وحدتين على الأقل في تطبيق واحد منشور، مثل مساعد متعدّد الوسائط أو خط لفهم المستندات.

> **المشروع الختامي**
>
> انشره على GitHub مع ملف README واضح، وتقييم، وفيديو عرض قصير.

## مصادرك الأساسية

- [Andrew Ng, Deep Learning Specialization (high level)](https://www.coursera.org/specializations/deep-learning)
- [DeepLearning.AI, courses and short courses (high level)](https://www.deeplearning.ai)
- [Andrej Karpathy, Neural Networks: Zero to Hero (deeper)](https://karpathy.ai/zero-to-hero.html)
- [Dive into Deep Learning (deeper)](https://d2l.ai)
