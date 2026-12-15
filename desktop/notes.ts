import type { Analysis, Cue } from '../shared/types'

// Hand-authored companion notes. They are never written into the AI cache.
const notes = [
  [
    '我过去每天早晨乘地铁去工作。',
    'used to 强调过去的习惯。把 to work 译作「去上班」，更符合日常表达。',
    '主语|I|我;谓语|used to take|过去常乘坐;宾语|the subway|地铁;目的|to work|去上班;时间|every morning|每天早上',
    'subway|ˈsʌbweɪ|n.|地铁，地下通道|take the subway 乘地铁|We took the subway downtown.',
    'used to do sth.|过去常常做某事，暗示现在已有变化。;take … to work|乘坐某种交通工具去上班。',
    'used to 常读作 /ˈjuːstə/，注意它和 use 的区别。to work 中的 to 也可能弱读为 /tə/。',
  ],
  [
    '在四月的一个星期一，车站为了修理而关闭了。',
    '用「因检修而关闭」合并状态和原因，表达更紧凑。',
    '时间|One Monday in April|四月的一个星期一;主语|the station|车站;谓语|was closed|关闭了;原因|for repairs|因检修',
    'repair|rɪˈpeə(r)|n. / v.|修理，修补|under repair 正在维修|The road is under repair.',
    'be closed for repairs|因维修暂停开放。',
    'was 和 for 都可能弱读，注意 closed 末尾的 /zd/。',
  ],
  [
    '作为等待一辆公交车的替代，我决定步行。',
    '先说放弃了哪个选择，再交代决定。',
    '状语|Instead of waiting for a bus|没有等公交车;主语|I|我;谓语|decided|决定;宾语|to walk|走路',
    'instead|ɪnˈsted|adv.|代替，反而|instead of 后接名词或动名词|Try walking instead.',
    'instead of doing|没有做某事，转而采取另一种方式。;decide to do|决定做某事。',
    'instead of 中的 /d/ 可能与后面的元音相连。',
  ],
  [
    '我不知道自己在地下错过了多少。',
    '结合上下文，underground 是指坐地铁的过程。',
    '主语|I|我;谓语|had|有;宾语|no idea|毫无概念;从句|how much I was missing underground|在地下错过了多少',
    'miss|mɪs|v.|错过，未察觉|miss out on 错失机会|You missed a great show.',
    'have no idea|完全不知道，后面可以接疑问词引导的从句。',
    '注意 how much 引出的内容，听到 was missing 时回想主语 I。',
  ],
  [
    '就在拐角附近，一位面包师正在摆出温热的一条条面包。',
    '把量词融入语境，突出面包刚刚出炉的感觉。',
    '地点|Just around the corner|就在街角;主语|a baker|一位面包师;谓语|was setting out|正在摆出;宾语|warm loaves of bread|热面包',
    'loaf|ləʊf|n.|一条面包|复数形式为 loaves|I bought a loaf of bread.',
    'set out|在这里指摆放、陈列。',
    'loaves of 中的 /z/ 可能与 of 连读。留意复数词尾。',
  ],
  [
    '沿着街道再远一些，一个小女孩正在学习骑一辆自行车。',
    '用「再往前走」还原叙述者步行时的视角。',
    '地点|Further down the street|沿街再往前;主语|a little girl|一个小女孩;谓语|was learning|正在学习;宾语|to ride a bike|骑自行车',
    'further|ˈfɜːðə(r)|adv.|更远，进一步|further down 再往前|Walk a bit further.',
    'learn to do|学习做某事。',
    'ride a 中的 /d/ 可能和不定冠词 a 连读。',
  ],
  [
    '到我抵达办公室时，我感到完全清醒。',
    '「神清气爽」也传达了散步带来的好心情。',
    '时间从句|By the time I reached the office|到我抵达办公室时;主语|I|我;系动词|felt|感到;表语|wide awake|十分清醒',
    'awake|əˈweɪk|adj.|醒着的|stay awake 保持清醒|Are you still awake?',
    'by the time|到……的时候。;wide awake|完全清醒，wide 表示程度。',
    'reached 的过去式尾音 /t/ 在 the 前可能不明显。',
  ],
  [
    '这段步行比乘车只多用了十分钟。',
    '比较两种出行方式的耗时，only 强调差距小。',
    '主语|The walk|步行;谓语|took|花费;时间|only ten minutes longer|只多十分钟;比较对象|than the train ride|比坐地铁',
    'ride|raɪd|n. / v.|搭乘，车程|a train ride 一段火车车程|It was a short ride.',
    '时间 + longer than|表示比另一件事多花多少时间。',
    'ten minutes 连在一起时，/n/ 可能受 /m/ 影响发生同化。',
  ],
  [
    '现在我早一点离家，即使列车在准时运行的时候。',
    '把让步条件提前，突出现在的主动选择。',
    '时间|Now|现在;主语|I|我;谓语|leave|离开;宾语|home|家;时间|a little earlier|早一点;让步从句|even when the trains are running on time|即使列车准点',
    'earlier|ˈɜːliə(r)|adv.|更早|a little earlier 早一点|Can we start earlier?',
    'on time|准时，强调符合预定时间。',
    'trains are 中 are 可能弱读。不要漏掉 even 引出的让步语气。',
  ],
  [
    '那些额外的十分钟已经成为我一天中最喜欢的部分。',
    '用「多出来的」承接前文两种通勤方式的时间差。',
    '主语|Those extra ten minutes|多出来的十分钟;谓语|have become|已经成为;表语|my favorite part of the day|一天里最喜欢的时光',
    'extra|ˈekstrə|adj.|额外的，附加的|extra time 额外时间|We need an extra chair.',
    'have become|现在完成时，强调变化带来的当前结果。',
    'have 可能弱读为 /əv/，留意 become 的重音在第二音节。',
  ],
]
export function lessonNote(c: Cue, cues: Cue[]): Analysis {
  const i = cues.findIndex(x => x.id === c.id)
  const [literal, difference, parts, term, pairs, hint] = notes[i]
  const [word, ipa, pos, meaning, usage, example] = term.split('|')
  return {
    literal,
    natural: cues[i].zh,
    difference,
    grammar: parts.split(';').map(item => {
      const [part, en, zh] = item.split('|')
      return { part, en, zh }
    }),
    words: [{ word, ipa, pos, meaning, usage, example }],
    phrases: pairs.split(';').map(item => {
      const [en, zh] = item.split('|')
      return { en, zh }
    }),
    listening: [hint],
  }
}
