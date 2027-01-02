// The strands of each subject (類別) and what each one needs on the editor page.
// The teacher's page draws itself from this table, and the server asks the AI in
// the words of the same table. Names are in the i18n file as "area.<id>".
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BuiHomeworkAreas = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// source: what the questions are about.
//   text   a passage pupils read          script  a recording pupils only hear
//   sound  the teacher's own music        words   a list of words
// list: the kind of question a list of words becomes, where the page offers one.
//   any    a passage, read or heard, if wanted
//   (none) no passage; "extra" lets the teacher add an information text
// types: the kinds of question that suit it, the usual ones first. Only kinds that practise
//   the strand itself: listening is not speaking, and choosing is not dictation. The
//   teacher can still add any other kind from 其他題型.
// counts: the numbers the AI helper starts from. ai: only if it differs from types.
// focus: points to pick, as [Chinese, English, first year, last year].
const READ = ['choice', 'multi', 'fill', 'order', 'match', 'sort', 'mark', 'short'];
const HEAR = ['choice', 'multi', 'fill', 'order', 'match', 'sort', 'listen', 'short'];
const KNOW = ['choice', 'multi', 'fill', 'sort', 'match', 'order', 'spot', 'label', 'short', 'photo'];
const KNOWN = { choice: 3, fill: 2, sort: 1, match: 1 };
const know = (ask, eg, focus = [], more = {}) => ({ extra: true, types: KNOW, counts: KNOWN, ask, eg, focus, ...more });

// A strand of knowledge without the kinds that make no sense in it.
const without = (...kinds) => ({ types: KNOW.filter(type => !kinds.includes(type)) });

const TEXTS = ['narrative', 'expository', 'letter', 'diary', 'story', 'dialogue', 'poem'];
const FACTS = ['expository', 'situation', 'dialogue', 'story'];
const SCRIPTS = ['story', 'talk', 'announcement', 'news', 'introduction'];

const AREAS = {
  chinese: {
    reading: { source: 'text', types: READ, counts: { choice: 3, fill: 1, order: 1, short: 1 }, genres: TEXTS, eg: ['郊遊時減少廢物', 'Reducing waste on a hike'] },
    listening: { source: 'script', types: HEAR, counts: { choice: 3, multi: 1, fill: 1, order: 1 }, genres: SCRIPTS, eg: ['學校旅行的集合安排', 'Arrangements for a school outing'] },
    writing: { task: 'write', types: ['write', 'short', 'order', 'fix'], counts: { write: 1 }, genres: ['narrative', 'description', 'expository', 'letter', 'diary', 'note', 'argument'], eg: ['難忘的一天', 'A day to remember'],
      ask: '這是寫作功課，訓練學生寫句子、段落和文章。除了 write，其他題型都要幫助寫作：擴寫句子、改寫句子、用指定詞語或句式造句、重組句子。short 題要寫明用甚麼詞語或句式造句，並附參考句子。' },
    speaking: { task: 'speak', list: 'word', types: ['speak', 'word'], counts: { speak: 2 }, eg: ['我最喜歡的節日', 'My favourite festival'],
      ask: '這是說話功課，學生用錄音作答，訓練朗讀、口頭報告、回答問題和用粵語讀出詞語。word 題讓學生聽讀音、跟筆順寫字，再讀出詞語，不少是非華語學生：選取日常生活常用、筆畫不太多的詞語，不可重複。' },
    language: { extra: true, types: ['choice', 'fill', 'order', 'match', 'punct', 'fix', 'mark', 'sort', 'multi', 'short'], counts: { choice: 3, fill: 3, order: 1, match: 1 }, eg: ['「一邊……一邊……」句式', 'A sentence pattern'],
      ask: '這是語文知識功課。考語文知識和運用：詞語解釋和運用、量詞、標點、關聯詞、句式、修辭、成語、重組句子。填充和選擇題的句子要有足夠線索，令答案只有一個。',
      focus: [['詞語運用', 'Word use'], ['量詞', 'Measure words', 1, 4], ['標點符號', 'Punctuation'], ['近義詞和反義詞', 'Synonyms and antonyms'], ['詞性', 'Parts of speech', 2, 6], ['關聯詞', 'Connectives', 2, 6], ['句式', 'Sentence patterns'], ['修辭', 'Figures of speech', 3, 6], ['成語', 'Idioms', 3, 6], ['錯別字', 'Wrong characters']] },
    dictation: { source: 'words', list: 'dictation', types: ['dictation', 'fix'], counts: { dictation: 8 }, eg: ['天氣和季節的詞語', 'Weather and season words'],
      ask: '這是默書功課：選取符合該年級和主題、值得默寫的詞語，不可重複。meaning 用淺白的說話解釋詞語的意思。' },
  },
  english: {
    reading: { source: 'text', types: READ, counts: { choice: 3, fill: 2, order: 1, short: 1 }, genres: TEXTS, eg: ['A day at the beach', 'A day at the beach'] },
    listening: { source: 'script', types: HEAR, counts: { choice: 3, multi: 1, fill: 2 }, genres: SCRIPTS, eg: ['An announcement at the zoo', 'An announcement at the zoo'] },
    writing: { task: 'write', types: ['write', 'short', 'order', 'fix'], counts: { write: 1 }, genres: ['story', 'description', 'letter', 'email', 'diary', 'note', 'argument'], eg: ['My best friend', 'My best friend'],
      ask: 'This is writing homework. Besides "write", every question must help pupils write: joining or expanding sentences, rewriting with a given pattern, reordering words. A "short" question asks for a sentence with given words or a given pattern, with a model sentence.' },
    speaking: { task: 'speak', types: ['speak'], counts: { speak: 2 }, eg: ['My school day', 'My school day'],
      ask: 'This is speaking homework answered by recording: reading aloud, short talks, answering questions and giving opinions.' },
    grammar: { extra: true, types: ['choice', 'fill', 'order', 'fix', 'match', 'punct', 'mark', 'sort', 'short'], counts: { choice: 3, fill: 4, order: 2 }, eg: ['Past tense: a school trip', 'Past tense: a school trip'],
      ask: 'This is grammar homework. Test grammar and usage: tenses, prepositions, pronouns, articles, plurals, connectives, question words, sentence order. Give enough clues in each sentence for exactly one answer to be right; when a verb form is tested, put the base verb in round brackets after the blank, e.g. "Yesterday she [went] (go) to the park."',
      focus: [['現在式', 'Present tense'], ['過去式', 'Past tense', 2, 6], ['將來式', 'Future tense', 3, 6], ['現在進行式', 'Present continuous tense', 2, 6], ['現在完成式', 'Present perfect tense', 5, 6], ['介詞', 'Prepositions'], ['代名詞', 'Pronouns'], ['冠詞', 'Articles'], ['眾數', 'Plurals'], ['連接詞', 'Connectives', 2, 6], ['疑問詞', 'Question words'], ['比較級', 'Comparatives', 4, 6]] },
    vocabulary: { extra: true, types: ['match', 'choice', 'fill', 'sort', 'dictation', 'spot', 'label', 'multi'], counts: { match: 1, choice: 4, fill: 3, sort: 1 }, eg: ['Food and drinks', 'Food and drinks'],
      ask: 'This is vocabulary homework. Test the meaning, use and spelling of words on the topic, in short everyday sentences. Give enough clues for exactly one answer to be right. In a "match" question, join each word to its meaning or its opposite.',
      focus: [['食物', 'Food'], ['家人', 'Family', 1, 3], ['動物', 'Animals'], ['學校', 'School'], ['天氣', 'Weather'], ['職業', 'Jobs'], ['地方', 'Places'], ['運動', 'Sports'], ['感受', 'Feelings'], ['交通工具', 'Transport']] },
    dictation: { source: 'words', list: 'dictation', types: ['dictation', 'fix'], counts: { dictation: 8 }, eg: ['Animals at the zoo', 'Animals at the zoo'],
      ask: 'This is spelling homework. Choose useful words on the topic that suit this grade, with no repeats. "meaning" explains the word in simple English.' },
  },
  math: {
    number: { types: ['calc', 'choice', 'fill', 'order', 'match', 'sort', 'multi', 'tool'], counts: { calc: 4, choice: 2, fill: 2 }, tool: 'fraction', eg: ['兩位數乘法應用題', 'Two-digit multiplication word problems'],
      ask: '只考「數」範疇：數的認識、大小比較、四則運算和應用題。tool 只用分數圖或數線。',
      focus: [['加法', 'Addition', 1, 4], ['減法', 'Subtraction', 1, 4], ['乘法', 'Multiplication', 2, 5], ['除法', 'Division', 2, 5], ['四則混合計算', 'Mixed operations', 3, 6], ['倍數和因數', 'Multiples and factors', 4, 5], ['分數', 'Fractions', 3, 6], ['小數', 'Decimals', 4, 6], ['百分數', 'Percentages', 6, 6], ['比較大小', 'Comparing numbers'], ['應用題', 'Word problems']] },
    algebra: { types: ['fill', 'choice', 'calc', 'match'], counts: { fill: 3, choice: 3 }, eg: ['用方程解應用題', 'Solving problems with equations'],
      ask: '只考「代數」範疇：小五、小六考用符號代表數、簡易方程和用方程解應用題。只問一個未知量，必須有唯一解，勿把代數符號放進核對用 expression。',
      focus: [['找出未知數', 'Missing numbers', 1, 4], ['數的規律', 'Number patterns'], ['用符號代表數', 'Letters for numbers', 5, 6], ['簡易方程', 'Simple equations', 5, 6]] },
    measures: { types: ['tool', 'calc', 'choice', 'fill', 'match', 'order', 'sort'], counts: { tool: 4, calc: 2, choice: 2 }, tool: 'scale', eg: ['看磅秤和量杯讀刻度', 'Read scales and measuring jugs'],
      ask: '只考「度量」範疇：貨幣、時間、長度、重量、容量、周界、面積、體積和速率，按年級選取。要考選用合適單位、單位換算和生活應用。tool 題只用磅秤、量杯、間尺、溫度計或時鐘，小六可使用量角器 angle。純單位換算及混合單位換算用 calc，限單一數值答案，單位填 unit，核對算式填 expression。',
      focus: [['時間', 'Time', 1, 5], ['貨幣', 'Money', 1, 3], ['長度和距離', 'Length and distance', 1, 5], ['單位換算', 'Unit conversion', 2, 6], ['重量', 'Weight', 3, 5], ['容量', 'Capacity', 3, 5], ['量角器', 'Protractor', 6, 6], ['周界', 'Perimeter', 4, 6], ['面積', 'Area', 4, 6], ['體積', 'Volume', 5, 6], ['速率', 'Speed', 6, 6]] },
    shapes: { tool: 'polygon', types: ['tool', 'choice', 'multi', 'sort', 'match', 'fill'], counts: { tool: 2, choice: 3, fill: 1, sort: 1, match: 1 }, eg: ['四邊形的特性', 'Properties of quadrilaterals'],
      ask: '只考「圖形與空間」範疇：平面圖形、立體圖形、線、角、方向和對稱，按年級選取。量度角度屬小六度量。辨認多邊形邊數用 polygon。其他題考圖形性質，資料須足夠。選擇題要區分必要和充分條件，不要用互相包含的選項。',
      focus: [['平面圖形', 'Flat shapes'], ['立體圖形', 'Solid shapes'], ['角', 'Angles', 2, 5], ['平行和垂直', 'Parallel and perpendicular', 2, 5], ['四邊形', 'Quadrilaterals', 2, 5], ['三角形', 'Triangles', 3, 6], ['方向', 'Directions', 1, 5], ['對稱', 'Symmetry', 6, 6], ['圓', 'Circles', 5, 6]] },
    data: { types: ['tool'], counts: { tool: 5 }, tool: 'chart', eg: ['全班最喜歡的水果', 'The class’s favourite fruit'],
      ask: '只考讀統計圖。每題必須用 chart 提供有意義的圖名、簡短類別和合理數據，不可用文字列出數據。折線圖的橫軸要按時間排列。',
      focus: [['象形圖', 'Pictograms', 2, 4], ['棒形圖', 'Bar charts', 3, 4], ['複合棒形圖', 'Grouped bar charts', 5, 6], ['折線圖', 'Line graphs', 6, 6], ['平均數', 'Averages', 6, 6], ['圓形圖', 'Pie charts', 6, 6]] },
  },
  science: {
    life: know('只考「生命與環境」範疇：生物和非生物、植物、動物、人體、健康、生物與環境、生態。', ['植物的生長', 'How plants grow'], [['植物', 'Plants'], ['動物', 'Animals'], ['人體', 'The human body'], ['生物與環境', 'Living things and habitats'], ['環境保護', 'Protecting the environment']]),
    matter: know('只考「物質、能量和變化」範疇：物料的特性、水和空氣、熱、光、聲音、電、力和運動。', ['水的三態', 'States of water'], [['物料的特性', 'Materials'], ['水', 'Water'], ['空氣', 'Air'], ['光和聲音', 'Light and sound'], ['熱', 'Heat', 3, 6], ['電', 'Electricity', 3, 6], ['力和運動', 'Forces and motion']]),
    earth: know('只考「地球與太空」範疇：天氣和季節、日與夜、地球的資源、太陽系、月亮和太空。', ['日與夜的成因', 'Why we have day and night'], [['天氣和季節', 'Weather and seasons'], ['日與夜', 'Day and night'], ['太陽系', 'The solar system', 3, 6], ['月亮', 'The Moon'], ['地球的資源', 'The Earth’s resources', 3, 6]]),
    stse: know('只考「科學、科技、工程與社會」範疇：科學過程和公平測試、科技發明、簡單工程設計、航天科技、科技對生活的影響。', ['公平測試', 'Fair tests'], [['公平測試', 'Fair tests', 3, 6], ['觀察和量度', 'Observing and measuring'], ['簡單機械', 'Simple machines', 3, 6], ['航天科技', 'Space technology'], ['生活中的科技', 'Everyday technology']]),
  },
  humanities: {
    health: know('只考「健康與生活」範疇：個人成長、衞生習慣、均衡飲食、情緒、安全、與家人和朋友相處。', ['均衡飲食', 'A balanced diet'], [['均衡飲食', 'A balanced diet'], ['情緒', 'Feelings'], ['家居和道路安全', 'Home and road safety'], ['家人和朋友', 'Family and friends']]),
    environment: know('只考「環境與生活」範疇：香港的地理和社區環境、自然災害、保育和可持續生活。', ['香港的郊野公園', 'Hong Kong’s country parks'], [['我的社區', 'My neighbourhood', 1, 3], ['香港的地理', 'Hong Kong’s geography', 3, 6], ['保育', 'Conservation'], ['減少廢物', 'Reducing waste']]),
    finance: know('只考「理財與經濟」範疇：需要和想要、儲蓄、精明消費、零用錢預算、香港的行業。', ['精明使用零用錢', 'Spending pocket money wisely'], [['需要和想要', 'Needs and wants'], ['儲蓄', 'Saving'], ['精明消費', 'Spending wisely'], ['香港的行業', 'Work in Hong Kong', 3, 6]], without('spot', 'label')),
    society: know('只考「社會與公民」範疇：學校和社區生活、公共設施和服務、權利和責任、守法、《基本法》的基礎認識。', ['社區設施和服務', 'Community services'], [['社區設施', 'Community services'], ['規則和法律', 'Rules and laws'], ['權利和責任', 'Rights and duties', 3, 6], ['《基本法》', 'The Basic Law', 4, 6]]),
    country: know('只考「國家與我」範疇：國家的地理和象徵、歷史朝代和人物、傳統節日和中華文化。', ['中國傳統節日', 'Chinese traditional festivals'], [['傳統節日', 'Traditional festivals'], ['國家象徵', 'National symbols'], ['歷史人物', 'People in history'], ['中華文化', 'Chinese culture'], ['國家的地理', 'China’s geography', 4, 6]]),
    world: know('只考「世界與我」範疇：世界各地的地理、文化和生活、國際合作、全球問題。', ['世界各地的飲食文化', 'Food around the world'], [['七大洲和五大洋', 'Continents and oceans', 3, 6], ['各地文化', 'Cultures of the world'], ['全球問題', 'Global issues', 4, 6]]),
  },
  'general-studies': {
    health: know('只考「健康與生活」範疇：個人成長、衞生、飲食、安全、情緒和人際關係。', ['均衡飲食', 'A balanced diet'], [['均衡飲食', 'A balanced diet'], ['個人衞生', 'Hygiene'], ['安全', 'Safety'], ['情緒', 'Feelings']]),
    environment: know('只考「人與環境」範疇：植物、動物、天氣、地理環境和環境保護。', ['植物的生長', 'How plants grow'], [['植物', 'Plants'], ['動物', 'Animals'], ['天氣', 'Weather'], ['環境保護', 'Protecting the environment']]),
    technology: know('只考「日常生活中的科學與科技」範疇：水、空氣、光、聲音、電、熱、力、簡單機械和科技發明。', ['電的使用', 'Using electricity'], [['水和空氣', 'Water and air'], ['光和聲音', 'Light and sound'], ['電', 'Electricity', 3, 6], ['力和機械', 'Forces and machines', 3, 6]]),
    society: know('只考「社區與公民」範疇：社區設施和服務、公民責任、規則和法律、理財。', ['社區設施和服務', 'Community services'], [['社區設施', 'Community services'], ['公民責任', 'Civic duties'], ['規則和法律', 'Rules and laws'], ['理財', 'Money sense']]),
    identity: know('只考「國民身份認同與中華文化」範疇：國家象徵、歷史、傳統節日和中華文化。', ['中國傳統節日', 'Chinese traditional festivals'], [['傳統節日', 'Traditional festivals'], ['國家象徵', 'National symbols'], ['歷史人物', 'People in history'], ['中華文化', 'Chinese culture']]),
    information: know('只考「了解世界與認識資訊年代」範疇：世界各地的文化和地理、傳媒、資訊素養和網上安全。', ['分辨網上資訊', 'Judging online information'], [['各地文化', 'Cultures of the world'], ['傳媒', 'The media', 3, 6], ['網上安全', 'Online safety'], ['分辨資訊', 'Judging information', 3, 6]], without('label')),
  },
  putonghua: {
    listening: { source: 'script', types: HEAR, counts: { choice: 3, listen: 2, fill: 1 }, genres: SCRIPTS, eg: ['在超級市場購物', 'Shopping at the supermarket'] },
    speaking: { task: 'speak', types: ['speak'], counts: { speak: 2 }, eg: ['介紹我的家人', 'Introducing my family'],
      ask: '這是普通話說話功課，學生用普通話錄音作答，訓練朗讀、會話應對和口頭表達。文字要用普通話的說法。' },
    reading: { source: 'text', types: ['choice', 'fill', 'match', 'order', 'sort', 'multi', 'short'], counts: { choice: 3, fill: 1, match: 1, order: 1 }, genres: ['narrative', 'dialogue', 'story', 'poem', 'expository'], eg: ['秋天的公園', 'The park in autumn'] },
    pinyin: { types: ['choice', 'match', 'dictation', 'sort', 'fill', 'listen', 'multi'], counts: { choice: 3, match: 1, dictation: 2, sort: 1 }, eg: ['購物常用詞語', 'Shopping words'],
      ask: '這是普通話拼寫功課：聲母、韻母、聲調、輕聲、兒化，和粵語說法與普通話說法的對照。拼音必須準確，並標上聲調符號，例如「pútōnghuà」。',
      focus: [['聲母', 'Initials'], ['韻母', 'Finals'], ['聲調', 'Tones'], ['輕聲', 'Neutral tone', 3, 6], ['兒化', 'R-ending', 3, 6], ['粵普對照', 'Cantonese and Putonghua words']] },
  },
  computer: {
    coding: know('只考編程與計算思維：次序、重複、條件、分解問題、找出和改正程式錯誤。程式步驟要用文字清楚寫在題目內。', ['用重複指令走路線', 'Using loops to follow a path'], [['次序', 'Sequence'], ['重複', 'Loops'], ['條件', 'Conditions', 3, 6], ['找出程式錯誤', 'Finding bugs']], { types: ['choice', 'order', 'match', 'fill', 'multi', 'sort', 'short', 'photo'], counts: { choice: 3, order: 2, match: 1, fill: 1 } }),
    skills: know('只考電腦操作和數碼工具：電腦各部分、檔案管理、文書處理、簡報、試算表和搜尋資料。', ['電腦各部分的名稱', 'Parts of a computer'], [['電腦各部分', 'Parts of a computer'], ['檔案管理', 'Managing files', 2, 6], ['文書和簡報', 'Documents and slides', 3, 6], ['搜尋資料', 'Searching']]),
    safety: know('只考網絡安全和資訊素養：保護私隱和密碼、網絡欺凌、分辨真假資訊、健康使用電子產品、版權。', ['保護個人資料', 'Protecting personal data'], [['保護私隱', 'Privacy'], ['密碼', 'Passwords'], ['分辨真假資訊', 'Real or false information'], ['網絡欺凌', 'Cyberbullying', 3, 6], ['版權', 'Copyright', 4, 6]], without('label', 'photo')),
    ai: know('只考人工智能：甚麼是人工智能、生活中的應用、它會出錯、正確和負責任地使用。', ['生活中的人工智能', 'AI in everyday life'], [['生活中的應用', 'Everyday uses'], ['它會出錯', 'It can be wrong'], ['負責任地使用', 'Responsible use']], without('spot', 'label', 'photo')),
  },
  'visual-arts': {
    elements: know('只考視覺元素、組織原理、物料和技法：顏色、線條、形狀、質感、構圖、對比、重複、工具。', ['三原色與混色', 'Primary colours and mixing'], [['顏色', 'Colour'], ['線條和形狀', 'Line and shape'], ['構圖', 'Composition', 3, 6], ['物料和工具', 'Materials and tools']]),
    making: { types: ['photo', 'short'], counts: { short: 2 }, eg: ['設計一張環保海報', 'Designing a green poster'],
      ask: '這是視覺藝術創作功課。short 題要引導學生構思作品：主題、顏色、物料、構圖和想表達的意思，一題只問一方面。' },
    appreciation: know('只考藝術評賞：描述、分析和欣賞作品、藝術形式、中外著名作品和藝術家、中國藝術。題目沒有圖片，要用文字描述所問的內容。', ['中國水墨畫', 'Chinese ink painting'], [['中國藝術', 'Chinese art'], ['世界名畫', 'Famous paintings'], ['描述作品', 'Describing a work']], without('order', 'photo')),
  },
  music: {
    theory: know('只考樂理：節奏、音符和休止符的時值、拍號、音高、力度和速度記號。', ['音符的時值', 'Note values'], [['音符時值', 'Note values'], ['節奏和拍號', 'Rhythm and time'], ['音高', 'Pitch'], ['力度和速度', 'Dynamics and tempo']]),
    instruments: know('只考樂器和音樂知識：中西樂器的分類和發聲方法、樂團、著名作曲家和樂曲。', ['中國樂器的分類', 'Kinds of Chinese instruments'], [['中國樂器', 'Chinese instruments'], ['西方樂器', 'Western instruments'], ['作曲家', 'Composers', 3, 6]], { types: ['choice', 'match', 'sort', 'fill', 'multi', 'listen', 'spot', 'label', 'short'], ai: ['choice', 'match', 'sort', 'fill', 'multi', 'short'] }),
    appreciation: { source: 'sound', types: ['choice', 'multi', 'sort', 'short', 'match', 'listen'], ai: ['choice', 'multi', 'sort', 'short', 'match'], counts: { choice: 2, short: 2 }, eg: ['聆聽進行曲', 'Listening to a march'],
      ask: '這是音樂欣賞功課，學生會先聽老師提供的音樂。你聽不到這段音樂，所以不可問只有聽過才知道的事實；考和主題有關的音樂知識，short 題問學生的感受和觀察。' },
    performing: { types: ['speak'], ai: [], counts: {} },
  },
  pe: {
    skills: know('只考運動技能和規則：基本動作、球類、田徑、體操、游泳和比賽規則。', ['籃球的基本規則', 'Basic basketball rules'], [['球類', 'Ball games'], ['田徑', 'Athletics'], ['游泳', 'Swimming'], ['體操', 'Gymnastics']], without('photo')),
    fitness: know('只考健康和體適能：運動對身體的好處、體適能、休息和飲食。', ['運動對身體的好處', 'Why exercise is good'], [['運動的好處', 'Benefits of exercise'], ['體適能', 'Fitness', 3, 6], ['休息和飲食', 'Rest and food']]),
    safety: know('只考運動安全和體育精神：熱身和緩和運動、合適的衣物、簡單急救、公平競賽和團隊合作。', ['運動前的熱身', 'Warming up'], [['熱身', 'Warming up'], ['運動安全', 'Playing safely'], ['體育精神', 'Sportsmanship']], without('label', 'photo')),
  },
};
// 綜合: the kinds of question that make sense in the subject, whatever the strand.
const LANGUAGE = ['choice', 'fill', 'order', 'match', 'sort', 'multi', 'listen', 'mark', 'fix', 'punct', 'dictation', 'word', 'short', 'speak', 'write', 'spot', 'label', 'photo'];
const MIXED = {
  chinese: { types: LANGUAGE, counts: { choice: 3, fill: 2, sort: 1, order: 1 }, genres: TEXTS },
  english: { types: LANGUAGE.filter(type => type !== 'word'), counts: { choice: 3, fill: 3, order: 1, match: 1 }, genres: TEXTS },
  putonghua: { types: LANGUAGE.filter(type => !['mark', 'fix', 'punct', 'word', 'write'].includes(type)), counts: { choice: 2, listen: 2, match: 1, dictation: 2 } },
  math: { types: ['calc', 'choice', 'fill', 'tool', 'order', 'match', 'sort', 'multi'], counts: { calc: 3, tool: 2, choice: 2, fill: 1 } },
};
for (const subject of Object.keys(AREAS)) {
  // Whatever suits a strand of the subject suits its mixed homework, and nothing else.
  const fits = new Set(Object.values(AREAS[subject]).flatMap(area => area.types));
  AREAS[subject].mixed = { source: 'any', types: [...KNOW, 'listen', 'speak'].filter(type => fits.has(type)), counts: KNOWN, ...MIXED[subject] };
}
// Strands that became part of another, for homework already made in them.
const MOVED = { chinese: { cantonese: 'speaking' } };
const placed = (subject, category) => MOVED[subject]?.[category] || category;

const idsOf = subject => Object.keys(AREAS[subject] || AREAS.chinese);
// Homework made before there were strands is placed by what is in it.
function areaOf({ subject, category: chosen, passage = {}, questions = [] }) {
  const all = AREAS[subject] || AREAS.chinese, ids = Object.keys(all), category = placed(subject, chosen);
  if (Object.hasOwn(all, category || '')) return category;
  if (passage.mode === 'listen' && (passage.text || passage.audio)) return all.listening ? 'listening' : 'mixed';
  if (passage.text) return all.reading ? 'reading' : 'mixed';
  return questions.length ? 'mixed' : ids[0];
}
const get = (subject, category) => { const area = (AREAS[subject] || AREAS.chinese)[placed(subject, category)]; return area && { genres: FACTS, focus: [], ...area }; };
const yearOf = grade => Number(String(grade).slice(1)) || 3;
const focusFor = (area, grade) => { const year = yearOf(grade); return area.focus.filter(([, , from = 1, to = 6]) => year >= from && year <= to); };

function mathAreas(grade){
  const y=yearOf(grade);
  return idsOf('math').filter(k=>!(k==='algebra'&&y<5||k==='data'&&y<2));
}
function mathTools(grade,category){
  const y=yearOf(grade);
  const kinds={
    number:y<3?[]:['fraction','line'],
    measures:['clock','ruler',...(y>=3?['scale','jug']:[]),...(y===6?['angle']:[])],
    shapes:['polygon'],data:y>=2?['chart']:[],algebra:[]
  };
  return category==='mixed'?Object.values(kinds).flat():kinds[category]||[];
}
return { mathAreas, mathTools, SCRIPTS, idsOf, areaOf, get, yearOf, focusFor };
});
