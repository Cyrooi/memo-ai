/* Memo Ai instant local knowledge pack.
   Source notes: ~/workspace/your_files/everything-world-universe-notes.md
   Design: compact JSON-compatible entries {id,cat,q,keys,a}.
   - q = simple-English question, a = short answer (1-2 sentences)
   - keys = match phrases/words for lookup (not shown to user)
   - No network, no API key, no tokens. Use before calling a model for
     common facts; if lookup() returns null, fall back to a free model.
   Browser: window.MemoKnowledge.lookup("how old is the universe?")
   Node:    const {lookup,ENTRIES}=require("./memo-knowledge.js");
*/
(function (root) {
"use strict";
const ENTRIES=[
/* universe (15) */
{id:"u01",cat:"universe",q:"How old is the universe?",keys:["age universe","old universe","universe age"],a:"The universe is about 13.8 billion years old."},
{id:"u02",cat:"universe",q:"What was the Big Bang?",keys:["big bang","universe start","how universe began"],a:"The Big Bang was the start of the universe expanding from an extremely hot, dense point about 13.8 billion years ago. It was not an explosion in space; space itself expanded."},
{id:"u03",cat:"universe",q:"How big is the observable universe?",keys:["observable universe","size universe","big universe"],a:"The observable universe is about 93 billion light-years across. It is larger than its age suggests because space expanded while light travelled."},
{id:"u04",cat:"universe",q:"What is a light-year?",keys:["light year","lightyear"],a:"A light-year is the distance light travels in one year, about 9.46 trillion km."},
{id:"u05",cat:"universe",q:"How fast is light?",keys:["speed light","light speed","fast light"],a:"Light travels at 299,792 km per second. Nothing with mass can go faster."},
{id:"u06",cat:"universe",q:"What is the universe made of?",keys:["universe made","dark energy percent","composition universe"],a:"About 68% dark energy, 27% dark matter, and only about 5% normal matter like stars, planets, and people."},
{id:"u07",cat:"universe",q:"What is dark matter?",keys:["dark matter"],a:"Dark matter is invisible matter we detect through its gravity. We do not yet know exactly what it is."},
{id:"u08",cat:"universe",q:"What is dark energy?",keys:["dark energy"],a:"Dark energy is the unknown thing pushing the universe to expand faster and faster. It makes up about 68% of the universe."},
{id:"u09",cat:"universe",q:"How many galaxies are there?",keys:["many galaxies","number galaxies"],a:"There are at least 200 billion galaxies, and maybe up to 2 trillion."},
{id:"u10",cat:"universe",q:"What is the Milky Way?",keys:["milky way","our galaxy"],a:"The Milky Way is our galaxy. It has about 100 to 400 billion stars."},
{id:"u11",cat:"universe",q:"What is the nearest large galaxy?",keys:["andromeda","nearest galaxy"],a:"Andromeda is the nearest large galaxy, about 2.5 million light-years away. It will merge with the Milky Way in about 4 billion years."},
{id:"u12",cat:"universe",q:"How do stars shine?",keys:["stars shine","fusion star","star energy"],a:"Stars shine by fusion: they join hydrogen into helium and release energy as light and heat."},
{id:"u13",cat:"universe",q:"What is a black hole?",keys:["black hole"],a:"A black hole has gravity so strong that even light cannot escape. The first photo of one was taken in 2019."},
{id:"u14",cat:"universe",q:"Where did elements like gold come from?",keys:["elements stars","gold from","star stuff","carbon from"],a:"Hydrogen and helium came from the Big Bang. Heavier elements like carbon, iron, and gold were forged inside stars and supernova explosions."},
{id:"u15",cat:"universe",q:"What will happen to the universe in the far future?",keys:["future universe","heat death","universe end"],a:"Expansion is accelerating. In trillions of years stars will burn out and the universe will become cold and dark, called heat death."},
/* solar system & space (12) */
{id:"s01",cat:"space",q:"How old is the Sun and Earth?",keys:["age sun","age earth","sun formed","earth formed"],a:"The Sun formed about 4.6 billion years ago, and Earth about 4.54 billion years ago."},
{id:"s02",cat:"space",q:"How long does sunlight take to reach Earth?",keys:["sunlight reach earth","light sun earth time"],a:"Sunlight takes about 8 minutes 20 seconds to reach Earth."},
{id:"s03",cat:"space",q:"What are the 8 planets in order?",keys:["planets order","8 planets","eight planets"],a:"Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, and Neptune. Pluto is a dwarf planet."},
{id:"s04",cat:"space",q:"Which is the biggest planet?",keys:["biggest planet","largest planet","jupiter size"],a:"Jupiter is the biggest planet. About 1,300 Earths could fit inside it."},
{id:"s05",cat:"space",q:"Which is the hottest planet?",keys:["hottest planet","venus hot"],a:"Venus is the hottest planet, about 465°C, because its thick carbon dioxide atmosphere traps heat."},
{id:"s06",cat:"space",q:"How far is the Moon?",keys:["moon distance","far moon","moon away"],a:"The Moon is about 384,400 km from Earth. It causes tides and moves away about 3.8 cm every year."},
{id:"s07",cat:"space",q:"How was the Moon formed?",keys:["moon formed","moon origin"],a:"The Moon formed about 4.5 billion years ago, likely from debris after a large object collided with early Earth."},
{id:"s08",cat:"space",q:"Are there robots on Mars?",keys:["mars rover","perseverance","robots mars"],a:"Yes. NASA's Perseverance rover has explored Mars since 2021. A human landing may happen in the 2030s or 2040s, but it is not guaranteed."},
{id:"s09",cat:"space",q:"What is an exoplanet?",keys:["exoplanet","planets other stars","alien life found"],a:"An exoplanet is a planet around another star. Over 5,500 are confirmed, but confirmed alien life has not been found yet."},
{id:"s10",cat:"space",q:"Who was the first human in space?",keys:["first human space","gagarin","first man space"],a:"Yuri Gagarin was the first human in space, in 1961. The first satellite, Sputnik, was launched in 1957."},
{id:"s11",cat:"space",q:"When did humans land on the Moon?",keys:["moon landing","apollo 11","landed moon when"],a:"Humans first landed on the Moon on 20 July 1969, on Apollo 11."},
{id:"s12",cat:"space",q:"What has India done in space?",keys:["india space","isro","chandrayaan","gaganyaan"],a:"ISRO's Chandrayaan-3 landed near the Moon's south pole on 23 August 2023, the first country to do so. Aditya-L1 studies the Sun, and Gaganyaan is India's planned human mission."},
/* Earth (12) */
{id:"e01",cat:"earth",q:"How big is Earth?",keys:["earth diameter","size earth","big earth"],a:"Earth is 12,742 km across and about 150 million km from the Sun."},
{id:"e02",cat:"earth",q:"How much of Earth is ocean?",keys:["earth ocean percent","surface ocean","71 percent"],a:"About 71% of Earth's surface is ocean and 29% is land."},
{id:"e03",cat:"earth",q:"What are the 7 continents?",keys:["continents","7 continents","seven continents"],a:"Asia, Africa, North America, South America, Antarctica, Europe, and Australia/Oceania. Asia is the biggest."},
{id:"e04",cat:"earth",q:"What is inside Earth?",keys:["inside earth","earth layers","earth core"],a:"Earth has a crust, a thick mantle, a liquid iron outer core that makes our magnetic field, and a solid iron inner core about 6,000°C."},
{id:"e05",cat:"earth",q:"What are plate tectonics?",keys:["plate tectonics","tectonic plates","earthquakes why"],a:"Earth's crust is broken into moving plates. Their collisions build mountains and cause earthquakes and volcanoes."},
{id:"e06",cat:"earth",q:"How were the Himalayas formed?",keys:["himalayas formed","india asia collision"],a:"India crashed into Asia about 50 million years ago. That collision pushed up the Himalayas, which are still rising."},
{id:"e07",cat:"earth",q:"What is the highest mountain?",keys:["highest mountain","everest height","tallest mountain"],a:"Mount Everest is the highest point on Earth, at 8,849 metres."},
{id:"e08",cat:"earth",q:"What is the deepest place in the ocean?",keys:["deepest ocean","mariana trench"],a:"The Mariana Trench is the deepest ocean area, about 11,000 metres down."},
{id:"e09",cat:"earth",q:"What is air made of?",keys:["atmosphere made","air composition","oxygen percent air"],a:"Earth's atmosphere is about 78% nitrogen, 21% oxygen, and 0.04% carbon dioxide."},
{id:"e10",cat:"earth",q:"How much of Earth's water is fresh?",keys:["fresh water percent","freshwater earth"],a:"Only about 2.5% of Earth's water is fresh, and most of that is locked in ice."},
{id:"e11",cat:"earth",q:"Why do we have seasons?",keys:["seasons why","why seasons","earth tilt"],a:"Seasons happen because Earth's axis tilts 23.5 degrees, not because Earth gets closer to or farther from the Sun."},
{id:"e12",cat:"earth",q:"Why is there a leap year?",keys:["leap year","365 days why"],a:"Earth takes 365.25 days to orbit the Sun, so an extra day is added about every 4 years."},
/* oceans & climate (12) */
{id:"c01",cat:"climate",q:"What are the 5 oceans?",keys:["5 oceans","five oceans","oceans names"],a:"Pacific, Atlantic, Indian, Southern, and Arctic. The Pacific is the biggest."},
{id:"c02",cat:"climate",q:"Where does our oxygen come from?",keys:["oxygen from","ocean oxygen","plankton oxygen"],a:"Oceans produce over 50% of our oxygen, mostly from tiny plankton. Plants on land produce much of the rest."},
{id:"c03",cat:"climate",q:"What is the difference between weather and climate?",keys:["weather climate difference","weather vs climate"],a:"Weather is what happens over days. Climate is the pattern of weather over decades."},
{id:"c04",cat:"climate",q:"What is the greenhouse effect?",keys:["greenhouse effect","greenhouse gases"],a:"Greenhouse gases like carbon dioxide and methane trap heat. It is natural and needed, but burning coal, oil, and gas has added too much."},
{id:"c05",cat:"climate",q:"How much carbon dioxide is in the air now?",keys:["co2 ppm","carbon dioxide level","420 ppm"],a:"Carbon dioxide has risen from about 280 parts per million before industry to over 420 today."},
{id:"c06",cat:"climate",q:"How much has Earth warmed?",keys:["earth warmed","global warming degrees","temperature rise"],a:"Earth has warmed about 1.2 to 1.5°C since pre-industrial times, causing stronger heatwaves, storms, and sea-level rise."},
{id:"c07",cat:"climate",q:"What is the Paris Agreement?",keys:["paris agreement","climate agreement 2015"],a:"In 2015 nearly 200 countries promised to limit warming to well below 2°C, ideally 1.5°C."},
{id:"c08",cat:"climate",q:"What are solutions to climate change?",keys:["climate solutions","stop climate change","reduce warming"],a:"Solar and wind power, batteries, electric vehicles, protecting forests, eating less meat, and using energy efficiently."},
{id:"c09",cat:"climate",q:"Why is climate change a risk for India?",keys:["india climate risk","monsoon climate","india warming"],a:"India faces heat, monsoon floods, and melting Himalayan glaciers. India is also one of the world's largest builders of renewable energy."},
{id:"c10",cat:"climate",q:"What is ocean acidification?",keys:["ocean acidification","acidic ocean"],a:"The ocean absorbs carbon dioxide and becomes more acidic. This harms shells and coral."},
{id:"c11",cat:"climate",q:"What is the Great Barrier Reef?",keys:["great barrier reef"],a:"The Great Barrier Reef in Australia is the largest living structure on Earth and can be seen from space."},
{id:"c12",cat:"climate",q:"How much plastic enters the ocean?",keys:["plastic ocean","ocean plastic tonnes"],a:"About 11 million tonnes of plastic enter the oceans every year."},
/* life & evolution (10) */
{id:"l01",cat:"life",q:"When did life begin on Earth?",keys:["life began","first life","life started earth"],a:"The first life, single cells, appeared about 4.0 to 3.8 billion years ago."},
{id:"l02",cat:"life",q:"What is DNA?",keys:["dna what","dna code"],a:"DNA is the molecule that stores life's instructions in a 4-letter code: A, T, C, and G. Humans have about 3 billion letters."},
{id:"l03",cat:"life",q:"How many genes do humans have?",keys:["human genes","many genes","20000 genes"],a:"Humans have about 20,000 genes. We share about 98.8% of our DNA with chimpanzees."},
{id:"l04",cat:"life",q:"What is evolution?",keys:["evolution","natural selection","darwin"],a:"Evolution is how life changes over generations through mutation and natural selection. Charles Darwin explained it in 1859."},
{id:"l05",cat:"life",q:"How many species are there?",keys:["many species","number species"],a:"There may be about 8.7 million species on Earth. We have named only about 1.5 million."},
{id:"l06",cat:"life",q:"What is photosynthesis?",keys:["photosynthesis"],a:"Photosynthesis is how plants turn sunlight, carbon dioxide, and water into food and oxygen."},
{id:"l07",cat:"life",q:"What killed the dinosaurs?",keys:["dinosaurs died","dinosaur extinction","asteroid dinosaurs"],a:"An asteroid hit Earth 66 million years ago and wiped out the dinosaurs, opening the way for mammals and humans."},
{id:"l08",cat:"life",q:"How many mass extinctions have there been?",keys:["mass extinctions","sixth extinction"],a:"There have been 5 mass extinctions. Scientists say human activity is causing a 6th one now."},
{id:"l09",cat:"life",q:"Why is biodiversity important?",keys:["biodiversity important","why biodiversity"],a:"Biodiversity supports our food, medicine, clean water, and climate safety. Species depend on each other in ecosystems."},
{id:"l10",cat:"life",q:"When did complex animals appear?",keys:["complex animals","animals appeared"],a:"Complex animals appeared about 600 million years ago, long after single-celled life began."},
/* body & health (14) */
{id:"h01",cat:"health",q:"How many cells are in the human body?",keys:["cells body","trillion cells"],a:"The human body has about 37 trillion cells."},
{id:"h02",cat:"health",q:"How many neurons are in the brain?",keys:["neurons brain","brain cells number"],a:"The brain has about 86 billion neurons, weighs about 1.4 kg, and uses about 20% of your energy."},
{id:"h03",cat:"health",q:"How many times does the heart beat a day?",keys:["heart beats day","heart pump litres"],a:"The heart beats about 100,000 times a day and pumps about 7,500 litres of blood."},
{id:"h04",cat:"health",q:"How many times do we breathe a day?",keys:["breathe day","breaths day","lungs air sacs"],a:"You breathe about 20,000 times a day. Your lungs have about 300 million tiny air sacs."},
{id:"h05",cat:"health",q:"What is the gut microbiome?",keys:["microbiome","gut bacteria"],a:"The gut microbiome is trillions of bacteria in your gut. They help digestion, immunity, and even mood."},
{id:"h06",cat:"health",q:"How do vaccines work?",keys:["vaccines work","vaccine how"],a:"Vaccines safely train the immune system to recognise a germ before it makes you sick. They have saved an estimated 150+ million lives in 50 years."},
{id:"h07",cat:"health",q:"What is CRISPR?",keys:["crispr","gene editing"],a:"CRISPR is a gene-editing tool from 2012 that lets scientists fix faulty genes. The first approved CRISPR medicine arrived in 2023."},
{id:"h08",cat:"health",q:"How much sleep do adults need?",keys:["sleep hours","much sleep need"],a:"Most adults need 7 to 9 hours of sleep. Poor sleep harms memory, mood, weight, and immunity."},
{id:"h09",cat:"health",q:"How much exercise do I need?",keys:["exercise week","much exercise","150 minutes"],a:"Aim for 150 minutes a week of moderate exercise, like brisk walking, plus some strength work."},
{id:"h10",cat:"health",q:"What is a healthy diet?",keys:["healthy diet","eat healthy","whole foods"],a:"Eat mostly whole foods: vegetables, fruits, whole grains, and protein, with less sugar, salt, and ultra-processed food."},
{id:"h11",cat:"health",q:"Is diabetes common in India?",keys:["diabetes india","india diabetes number"],a:"Yes. India has about 100 million people with diabetes, among the highest numbers in the world."},
{id:"h12",cat:"health",q:"How harmful is smoking?",keys:["smoking deaths","smoking harmful"],a:"Smoking kills about 8 million people a year worldwide. Not smoking is one of the best health choices."},
{id:"h13",cat:"health",q:"What is global life expectancy?",keys:["life expectancy","how long people live"],a:"Global life expectancy is about 73 years, and about 71 years in India."},
{id:"h14",cat:"health",q:"What are antibiotics and resistance?",keys:["antibiotics","penicillin","antibiotic resistance"],a:"Antibiotics like penicillin treat bacterial infections. Overuse creates resistant bacteria that medicines cannot kill easily."},
/* history (16) */
{id:"t01",cat:"history",q:"When did modern humans appear?",keys:["homo sapiens when","modern humans appeared","humans africa"],a:"Modern humans, Homo sapiens, appeared in Africa about 300,000 years ago."},
{id:"t02",cat:"history",q:"When did farming begin?",keys:["farming began","agriculture start"],a:"Farming began about 12,000 years ago. Food surplus led to villages, cities, writing, money, and empires."},
{id:"t03",cat:"history",q:"When was writing invented?",keys:["writing invented","first writing"],a:"Writing was invented about 5,500 years ago, around 3300 BCE, in Mesopotamia and Egypt."},
{id:"t04",cat:"history",q:"What was the Indus Valley civilisation?",keys:["indus valley","mohenjo daro"],a:"The Indus Valley civilisation, about 3300 to 1300 BCE, built planned cities like Mohenjo-daro with drains and baths."},
{id:"t05",cat:"history",q:"When were the pyramids built?",keys:["pyramids built","egypt pyramids when"],a:"Egypt's great pyramids were built around 2560 BCE."},
{id:"t06",cat:"history",q:"What was the Islamic Golden Age?",keys:["islamic golden age"],a:"In the Middle Ages, cities like Baghdad and Cordoba led the world in algebra, astronomy, and medicine."},
{id:"t07",cat:"history",q:"What was the largest land empire?",keys:["largest empire","mongol empire"],a:"The Mongol Empire, 1206 to 1368, was the largest land empire in history."},
{id:"t08",cat:"history",q:"What was the Black Death?",keys:["black death","plague europe"],a:"The Black Death plague of 1347 to 1351 killed about one-third of Europe."},
{id:"t09",cat:"history",q:"Why was the printing press important?",keys:["printing press","gutenberg"],a:"Gutenberg's printing press in the 1450s made books cheap, so knowledge spread much faster."},
{id:"t10",cat:"history",q:"What was the Industrial Revolution?",keys:["industrial revolution"],a:"From about 1760 to 1840 in Britain, steam engines, factories, and coal transformed production, cities, and pollution."},
{id:"t11",cat:"history",q:"When was World War I?",keys:["world war 1","world war i","ww1"],a:"World War I was 1914 to 1918 and killed about 20 million people."},
{id:"t12",cat:"history",q:"When was World War II?",keys:["world war 2","world war ii","ww2","holocaust"],a:"World War II was 1939 to 1945 and killed 70 to 85 million people, including 6 million Jews murdered in the Holocaust."},
{id:"t13",cat:"history",q:"When did India become independent?",keys:["india independence","india 1947","partition"],a:"India and Pakistan became independent in 1947. Partition displaced about 10 to 20 million people. India's Constitution began in 1950."},
{id:"t14",cat:"history",q:"What was the Cold War?",keys:["cold war","usa ussr"],a:"The Cold War, 1945 to 1991, was rivalry between the USA and USSR, with a nuclear arms race and space race. The UN was founded in 1945."},
{id:"t15",cat:"history",q:"When did the internet and smartphones arrive?",keys:["internet public","iphone 2007","web invented history"],a:"The World Wide Web arrived in 1989 to 1991. The iPhone in 2007 put the internet in every pocket."},
{id:"t16",cat:"history",q:"What was COVID-19?",keys:["covid","pandemic 2020","coronavirus deaths"],a:"COVID-19 was a pandemic in 2020 to 2022 with about 7 million confirmed deaths. Vaccines were made in under a year using mRNA technology."},
/* countries & people (10) */
{id:"p01",cat:"people",q:"How many people are in the world?",keys:["world population","many people world","8 billion"],a:"About 8.2 billion people live in the world (2025)."},
{id:"p02",cat:"people",q:"Which country has the most people?",keys:["most populous","india population","largest population country"],a:"India is the most populous country with about 1.45 billion people. It passed China in 2023."},
{id:"p03",cat:"people",q:"How many countries are there?",keys:["many countries","195 countries","un members"],a:"There are 195 commonly counted countries: 193 UN members plus Vatican City and Palestine."},
{id:"p04",cat:"people",q:"Which is the largest country by area?",keys:["largest country area","biggest country","russia area"],a:"Russia is the largest country by area, then Canada, the USA, China, and Brazil. India is 7th."},
{id:"p05",cat:"people",q:"How many languages are spoken?",keys:["many languages","7000 languages","most spoken language"],a:"About 7,000 languages are spoken. Mandarin Chinese has the most native speakers; English is the global bridge language."},
{id:"p06",cat:"people",q:"What are the biggest religions?",keys:["biggest religions","world religions percent"],a:"Approximately: Christianity 31%, Islam 25%, unaffiliated 16%, Hinduism 15%, and Buddhism 7%."},
{id:"p07",cat:"people",q:"How many people live in cities?",keys:["live cities percent","urban population"],a:"Over 55% of humans live in cities. By 2050 it may be about 68%."},
{id:"p08",cat:"people",q:"Has extreme poverty fallen?",keys:["extreme poverty","poverty fallen"],a:"Yes. Extreme poverty fell from about 36% in 1990 to under 9% in the 2020s, mostly due to China and India."},
{id:"p09",cat:"people",q:"Is India a democracy?",keys:["india democracy","largest democracy","india voters"],a:"Yes. India is the world's largest democracy, with about 970 million voters in the 2024 election."},
{id:"p10",cat:"people",q:"What are the UN, WHO, and IMF?",keys:["un who imf","global bodies","world bank who"],a:"The UN is for global cooperation, WHO for health, WTO for trade, and the IMF and World Bank for money and development."},
/* science (9) */
{id:"n01",cat:"science",q:"What is the scientific method?",keys:["scientific method"],a:"Observe, make a hypothesis, test it, check results, and let others repeat the test. A scientific theory is a well-proven explanation, not a guess."},
{id:"n02",cat:"science",q:"What did Newton discover?",keys:["newton","gravity discovered"],a:"Isaac Newton explained gravity and motion in 1687."},
{id:"n03",cat:"science",q:"What is Einstein's relativity?",keys:["einstein","relativity","e=mc2","emc2"],a:"Einstein showed space and time bend and E=mc² (1905/1915). GPS works only because we correct for relativity."},
{id:"n04",cat:"science",q:"What is quantum mechanics?",keys:["quantum mechanics","quantum physics"],a:"Quantum mechanics, from the 1920s, says tiny particles behave as both waves and particles, and probability rules."},
{id:"n05",cat:"science",q:"How many elements are there?",keys:["periodic table","many elements","118 elements"],a:"The periodic table has 118 elements. Atoms are made of protons, neutrons, and electrons."},
{id:"n06",cat:"science",q:"What is calculus and who made it?",keys:["calculus who","newton leibniz"],a:"Calculus is mathematics of change, developed by Newton and Leibniz. Statistics and probability help AI and medicine reason."},
{id:"n07",cat:"science",q:"Who was Alan Turing?",keys:["alan turing","turing test"],a:"Alan Turing founded computing theory in 1936 and proposed the Turing Test for machine intelligence in 1950."},
{id:"n08",cat:"science",q:"What are science's big open questions?",keys:["open questions science","unsolved science"],a:"What is dark matter and dark energy? How did life start? Are we alone? What is consciousness?"},
{id:"n09",cat:"science",q:"Does correlation mean causation?",keys:["correlation causation","correlation mean"],a:"No. Two things moving together does not prove one causes the other. Check who says it, the evidence, and whether experts agree."},
/* technology & AI (10) */
{id:"a01",cat:"tech",q:"How powerful are phones today?",keys:["phone powerful","transistors chip","moore law"],a:"Modern chips have tens of billions of transistors. Your phone is millions of times more powerful than the Apollo guidance computer."},
{id:"a02",cat:"tech",q:"When was the internet invented?",keys:["internet invented","arpanet","web invented"],a:"The internet began as ARPANET in 1969. The Web followed in 1989 to 1991, broadband in the 2000s, and mobile internet in the 2010s."},
{id:"a03",cat:"tech",q:"How many people are online?",keys:["people online","internet users","india internet users"],a:"About 5.5 billion people are online, about 68% of humanity. India has over 900 million internet users."},
{id:"a04",cat:"tech",q:"How does the internet work?",keys:["internet work","packets fibre","cloud what"],a:"Data travels as packets through fibre-optic cables, routers, and servers. The cloud is other people's computers, rented."},
{id:"a05",cat:"tech",q:"What is encryption?",keys:["encryption","end to end"],a:"Encryption scrambles messages so only the intended people can read them. WhatsApp and Signal use end-to-end encryption."},
{id:"a06",cat:"tech",q:"What is open source software?",keys:["open source","linux python github"],a:"Open source software is free for anyone to inspect and improve, like Linux, Python, and Wikipedia. GitHub hosts most of the world's code."},
{id:"a07",cat:"tech",q:"What is AI?",keys:["what is ai","artificial intelligence what","machine learning"],a:"AI is software that learns patterns from data. Deep learning uses neural networks, and large language models learn from huge text collections."},
{id:"a08",cat:"tech",q:"When did ChatGPT launch?",keys:["chatgpt launch","chatgpt when","transformer 2017"],a:"ChatGPT launched in November 2022 and reached 100 million users in 2 months. The Transformer behind it came in 2017."},
{id:"a09",cat:"tech",q:"What can AI do well and what are its limits?",keys:["ai limits","hallucinate","ai good at"],a:"AI is good at writing, coding help, translation, images, and tutoring. It can hallucinate false facts, inherit bias, and does not understand like a human, so verify important facts."},
{id:"a10",cat:"tech",q:"How do I stay safe online?",keys:["stay safe online","strong password","online safety"],a:"Use strong unique passwords, turn on 2-step verification, think before you share, and verify before you forward."}
];
const STOP=new Set("a an the is are was were what when where who why how many much do does did can i you me my of in on to for and or it its be have has had with from by at as".split(" "));
const SYN={old:"age",big:"size",large:"size",fast:"speed",started:"began",begin:"began",made:"composition",far:"distance",died:"extinction",killed:"extinction",formed:"origin",hottest:"hot",biggest:"largest",tallest:"highest",people:"population",humans:"human",co2:"carbon dioxide"};
function norm(s){return String(s||"").toLowerCase().replace(/[^a-z0-9%°²= ]+/g," ").replace(/\s+/g," ").trim();}
function toks(s){return norm(s).split(" ").filter(w=>w&&!STOP.has(w)).map(w=>SYN[w]||w);}
function scoreEntry(e,qt,qn){
  let s=0;const qT=new Set(toks(e.q)),kT=new Set();
  for(const k of e.keys){const kn=norm(k);if(qn.includes(kn))s+=12;for(const w of toks(k))kT.add(w);}
  for(const w of qt){if(kT.has(w))s+=4;if(qT.has(w))s+=3;}
  if(qt.length&&qt.every(w=>kT.has(w)||qT.has(w)))s+=4;
  return s;
}
/** search(query,limit=3) -> [{id,cat,q,a,score}] best first, [] if weak. */
function search(query,limit){
  const qn=norm(query),qt=[...new Set(toks(query))];
  if(!qt.length)return[];
  return ENTRIES.map(e=>({...e,score:scoreEntry(e,qt,qn)}))
    .filter(e=>e.score>=6).sort((x,y)=>y.score-x.score).slice(0,limit||3)
    .map(({id,cat,q,a,score})=>({id,cat,q,a,score}));
}
/** lookup(query) -> best entry {id,cat,q,a,score} or null (use a model then). */
function lookup(query){const r=search(query,1);return r.length?r[0]:null;}
const api={ENTRIES,entries:ENTRIES,lookup,lookupKnowledge:lookup,search,version:"1.0.0",count:ENTRIES.length};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
root.MemoKnowledge=api;
})(typeof window!=="undefined"?window:globalThis);
