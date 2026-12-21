/**
 * Cryptographic Random & Password Generation Engine
 *
 * Design references:
 * - 1Password Strong Password Generator (1Password/spg): CSPRNG rejection sampling
 *   for zero modulo bias, uniform sampling over policy-constrained spaces, and exact
 *   combinatorial min-entropy via inclusion-exclusion.
 * - Bitwarden / Chrome / KeePass: ambiguous character exclusion (0O1Il), curated
 *   web-compatible symbol sets, and Diceware-style passphrases.
 * - Apple iCloud Keychain: grouped hyphenated strong passwords (xxxxxx-xxxxxx-xxxxxx)
 *   for cross-device readability and typing ergonomics.
 * - BIP-39 English Wordlist (2,048 words, MIT License, exact 11 bits/word).
 */

const UINT32_RANGE = 0x100000000
const MAX_REJECTION_TRIALS = 256

export const AMBIGUOUS_CHARS = '0O1Il'

export const BASE_CHAR_SETS = Object.freeze({
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*-_+=?'
})

export const SMART_SEPARATORS = '0123456789!@.-_*'

// Official BIP-39 English wordlist (2,048 unique lowercase words, MIT License)
const BIP39_RAW = `abandon ability able about above absent absorb abstract absurd abuse access accident account accuse achieve acid \
acoustic acquire across act action actor actress actual adapt add addict address adjust admit adult advance \
advice aerobic affair afford afraid again age agent agree ahead aim air airport aisle alarm album \
alcohol alert alien all alley allow almost alone alpha already also alter always amateur amazing among \
amount amused analyst anchor ancient anger angle angry animal ankle announce annual another answer antenna antique \
anxiety any apart apology appear apple approve april arch arctic area arena argue arm armed armor \
army around arrange arrest arrive arrow art artefact artist artwork ask aspect assault asset assist assume \
asthma athlete atom attack attend attitude attract auction audit august aunt author auto autumn average avocado \
avoid awake aware away awesome awful awkward axis baby bachelor bacon badge bag balance balcony ball \
bamboo banana banner bar barely bargain barrel base basic basket battle beach bean beauty because become \
beef before begin behave behind believe below belt bench benefit best betray better between beyond bicycle \
bid bike bind biology bird birth bitter black blade blame blanket blast bleak bless blind blood \
blossom blouse blue blur blush board boat body boil bomb bone bonus book boost border boring \
borrow boss bottom bounce box boy bracket brain brand brass brave bread breeze brick bridge brief \
bright bring brisk broccoli broken bronze broom brother brown brush bubble buddy budget buffalo build bulb \
bulk bullet bundle bunker burden burger burst bus business busy butter buyer buzz cabbage cabin cable \
cactus cage cake call calm camera camp can canal cancel candy cannon canoe canvas canyon capable \
capital captain car carbon card cargo carpet carry cart case cash casino castle casual cat catalog \
catch category cattle caught cause caution cave ceiling celery cement census century cereal certain chair chalk \
champion change chaos chapter charge chase chat cheap check cheese chef cherry chest chicken chief child \
chimney choice choose chronic chuckle chunk churn cigar cinnamon circle citizen city civil claim clap clarify \
claw clay clean clerk clever click client cliff climb clinic clip clock clog close cloth cloud \
clown club clump cluster clutch coach coast coconut code coffee coil coin collect color column combine \
come comfort comic common company concert conduct confirm congress connect consider control convince cook cool copper \
copy coral core corn correct cost cotton couch country couple course cousin cover coyote crack cradle \
craft cram crane crash crater crawl crazy cream credit creek crew cricket crime crisp critic crop \
cross crouch crowd crucial cruel cruise crumble crunch crush cry crystal cube culture cup cupboard curious \
current curtain curve cushion custom cute cycle dad damage damp dance danger daring dash daughter dawn \
day deal debate debris decade december decide decline decorate decrease deer defense define defy degree delay \
deliver demand demise denial dentist deny depart depend deposit depth deputy derive describe desert design desk \
despair destroy detail detect develop device devote diagram dial diamond diary dice diesel diet differ digital \
dignity dilemma dinner dinosaur direct dirt disagree discover disease dish dismiss disorder display distance divert divide \
divorce dizzy doctor document dog doll dolphin domain donate donkey donor door dose double dove draft \
dragon drama drastic draw dream dress drift drill drink drip drive drop drum dry duck dumb \
dune during dust dutch duty dwarf dynamic eager eagle early earn earth easily east easy echo \
ecology economy edge edit educate effort egg eight either elbow elder electric elegant element elephant elevator \
elite else embark embody embrace emerge emotion employ empower empty enable enact end endless endorse enemy \
energy enforce engage engine enhance enjoy enlist enough enrich enroll ensure enter entire entry envelope episode \
equal equip era erase erode erosion error erupt escape essay essence estate eternal ethics evidence evil \
evoke evolve exact example excess exchange excite exclude excuse execute exercise exhaust exhibit exile exist exit \
exotic expand expect expire explain expose express extend extra eye eyebrow fabric face faculty fade faint \
faith fall false fame family famous fan fancy fantasy farm fashion fat fatal father fatigue fault \
favorite feature february federal fee feed feel female fence festival fetch fever few fiber fiction field \
figure file film filter final find fine finger finish fire firm first fiscal fish fit fitness \
fix flag flame flash flat flavor flee flight flip float flock floor flower fluid flush fly \
foam focus fog foil fold follow food foot force forest forget fork fortune forum forward fossil \
foster found fox fragile frame frequent fresh friend fringe frog front frost frown frozen fruit fuel \
fun funny furnace fury future gadget gain galaxy gallery game gap garage garbage garden garlic garment \
gas gasp gate gather gauge gaze general genius genre gentle genuine gesture ghost giant gift giggle \
ginger giraffe girl give glad glance glare glass glide glimpse globe gloom glory glove glow glue \
goat goddess gold good goose gorilla gospel gossip govern gown grab grace grain grant grape grass \
gravity great green grid grief grit grocery group grow grunt guard guess guide guilt guitar gun \
gym habit hair half hammer hamster hand happy harbor hard harsh harvest hat have hawk hazard \
head health heart heavy hedgehog height hello helmet help hen hero hidden high hill hint hip \
hire history hobby hockey hold hole holiday hollow home honey hood hope horn horror horse hospital \
host hotel hour hover hub huge human humble humor hundred hungry hunt hurdle hurry hurt husband \
hybrid ice icon idea identify idle ignore ill illegal illness image imitate immense immune impact impose \
improve impulse inch include income increase index indicate indoor industry infant inflict inform inhale inherit initial \
inject injury inmate inner innocent input inquiry insane insect inside inspire install intact interest into invest \
invite involve iron island isolate issue item ivory jacket jaguar jar jazz jealous jeans jelly jewel \
job join joke journey joy judge juice jump jungle junior junk just kangaroo keen keep ketchup \
key kick kid kidney kind kingdom kiss kit kitchen kite kitten kiwi knee knife knock know \
lab label labor ladder lady lake lamp language laptop large later latin laugh laundry lava law \
lawn lawsuit layer lazy leader leaf learn leave lecture left leg legal legend leisure lemon lend \
length lens leopard lesson letter level liar liberty library license life lift light like limb limit \
link lion liquid list little live lizard load loan lobster local lock logic lonely long loop \
lottery loud lounge love loyal lucky luggage lumber lunar lunch luxury lyrics machine mad magic magnet \
maid mail main major make mammal man manage mandate mango mansion manual maple marble march margin \
marine market marriage mask mass master match material math matrix matter maximum maze meadow mean measure \
meat mechanic medal media melody melt member memory mention menu mercy merge merit merry mesh message \
metal method middle midnight milk million mimic mind minimum minor minute miracle mirror misery miss mistake \
mix mixed mixture mobile model modify mom moment monitor monkey monster month moon moral more morning \
mosquito mother motion motor mountain mouse move movie much muffin mule multiply muscle museum mushroom music \
must mutual myself mystery myth naive name napkin narrow nasty nation nature near neck need negative \
neglect neither nephew nerve nest net network neutral never news next nice night noble noise nominee \
noodle normal north nose notable note nothing notice novel now nuclear number nurse nut oak obey \
object oblige obscure observe obtain obvious occur ocean october odor off offer office often oil okay \
old olive olympic omit once one onion online only open opera opinion oppose option orange orbit \
orchard order ordinary organ orient original orphan ostrich other outdoor outer output outside oval oven over \
own owner oxygen oyster ozone pact paddle page pair palace palm panda panel panic panther paper \
parade parent park parrot party pass patch path patient patrol pattern pause pave payment peace peanut \
pear peasant pelican pen penalty pencil people pepper perfect permit person pet phone photo phrase physical \
piano picnic picture piece pig pigeon pill pilot pink pioneer pipe pistol pitch pizza place planet \
plastic plate play please pledge pluck plug plunge poem poet point polar pole police pond pony \
pool popular portion position possible post potato pottery poverty powder power practice praise predict prefer prepare \
present pretty prevent price pride primary print priority prison private prize problem process produce profit program \
project promote proof property prosper protect proud provide public pudding pull pulp pulse pumpkin punch pupil \
puppy purchase purity purpose purse push put puzzle pyramid quality quantum quarter question quick quit quiz \
quote rabbit raccoon race rack radar radio rail rain raise rally ramp ranch random range rapid \
rare rate rather raven raw razor ready real reason rebel rebuild recall receive recipe record recycle \
reduce reflect reform refuse region regret regular reject relax release relief rely remain remember remind remove \
render renew rent reopen repair repeat replace report require rescue resemble resist resource response result retire \
retreat return reunion reveal review reward rhythm rib ribbon rice rich ride ridge rifle right rigid \
ring riot ripple risk ritual rival river road roast robot robust rocket romance roof rookie room \
rose rotate rough round route royal rubber rude rug rule run runway rural sad saddle sadness \
safe sail salad salmon salon salt salute same sample sand satisfy satoshi sauce sausage save say \
scale scan scare scatter scene scheme school science scissors scorpion scout scrap screen script scrub sea \
search season seat second secret section security seed seek segment select sell seminar senior sense sentence \
series service session settle setup seven shadow shaft shallow share shed shell sheriff shield shift shine \
ship shiver shock shoe shoot shop short shoulder shove shrimp shrug shuffle shy sibling sick side \
siege sight sign silent silk silly silver similar simple since sing siren sister situate six size \
skate sketch ski skill skin skirt skull slab slam sleep slender slice slide slight slim slogan \
slot slow slush small smart smile smoke smooth snack snake snap sniff snow soap soccer social \
sock soda soft solar soldier solid solution solve someone song soon sorry sort soul sound soup \
source south space spare spatial spawn speak special speed spell spend sphere spice spider spike spin \
spirit split spoil sponsor spoon sport spot spray spread spring spy square squeeze squirrel stable stadium \
staff stage stairs stamp stand start state stay steak steel stem step stereo stick still sting \
stock stomach stone stool story stove strategy street strike strong struggle student stuff stumble style subject \
submit subway success such sudden suffer sugar suggest suit summer sun sunny sunset super supply supreme \
sure surface surge surprise surround survey suspect sustain swallow swamp swap swarm swear sweet swift swim \
swing switch sword symbol symptom syrup system table tackle tag tail talent talk tank tape target \
task taste tattoo taxi teach team tell ten tenant tennis tent term test text thank that \
theme then theory there they thing this thought three thrive throw thumb thunder ticket tide tiger \
tilt timber time tiny tip tired tissue title toast tobacco today toddler toe together toilet token \
tomato tomorrow tone tongue tonight tool tooth top topic topple torch tornado tortoise toss total tourist \
toward tower town toy track trade traffic tragic train transfer trap trash travel tray treat tree \
trend trial tribe trick trigger trim trip trophy trouble truck true truly trumpet trust truth try \
tube tuition tumble tuna tunnel turkey turn turtle twelve twenty twice twin twist two type typical \
ugly umbrella unable unaware uncle uncover under undo unfair unfold unhappy uniform unique unit universe unknown \
unlock until unusual unveil update upgrade uphold upon upper upset urban urge usage use used useful \
useless usual utility vacant vacuum vague valid valley valve van vanish vapor various vast vault vehicle \
velvet vendor venture venue verb verify version very vessel veteran viable vibrant vicious victory video view \
village vintage violin virtual virus visa visit visual vital vivid vocal voice void volcano volume vote \
voyage wage wagon wait walk wall walnut want warfare warm warrior wash wasp waste water wave \
way wealth weapon wear weasel weather web wedding weekend weird welcome west wet whale what wheat \
wheel when where whip whisper wide width wife wild will win window wine wing wink winner \
winter wire wisdom wise wish witness wolf woman wonder wood wool word work world worry worth \
wrap wreck wrestle wrist write wrong yard year yellow you young youth zebra zero zone zoo`

export const WORDLIST = Object.freeze(BIP39_RAW.trim().split(/\s+/))

const randU32Buf = new Uint32Array(1)

const getCrypto = () => {
  const api = globalThis.crypto
  if (!api || typeof api.getRandomValues !== 'function') {
    throw new Error('Web Crypto API (crypto.getRandomValues) is unavailable')
  }
  return api
}

export const randomUint32 = () => {
  getCrypto().getRandomValues(randU32Buf)
  return randU32Buf[0]
}

/**
 * Unbiased cryptographically secure uniform integer in [0, n).
 * Eliminates modulo bias via rejection sampling (identical in principle to 1Password/spg).
 */
export const randomUint32n = (n) => {
  if (!Number.isInteger(n) || n <= 0 || n > UINT32_RANGE) {
    throw new RangeError(`randomUint32n range must be an integer in [1, 2^32], got ${n}`)
  }
  if (n === 1) return 0
  if (n <= 0x80000000 && (n & (n - 1)) === 0) {
    return (randomUint32() & (n - 1)) >>> 0
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % n)
  let v = randomUint32()
  while (v >= limit) {
    v = randomUint32()
  }
  return v % n
}

/**
 * Unbiased cryptographically secure uniform BigInt in [0, n).
 */
export const randomBigIntBelow = (n) => {
  if (typeof n !== 'bigint' || n <= 0n) {
    throw new RangeError('randomBigIntBelow requires a positive BigInt')
  }
  if (n === 1n) return 0n
  const bitLen = n.toString(2).length
  const byteLen = Math.ceil(bitLen / 8)
  const excessBits = byteLen * 8 - bitLen
  const topMask = 0xff >>> excessBits
  const bytes = new Uint8Array(byteLen)
  const cryptoApi = getCrypto()

  while (true) {
    cryptoApi.getRandomValues(bytes)
    bytes[0] &= topMask
    let val = 0n
    for (let i = 0; i < byteLen; i++) {
      val = (val << 8n) | BigInt(bytes[i])
    }
    if (val < n) return val
  }
}

export const pickRandom = (collection) => {
  if (!collection || collection.length === 0) {
    throw new RangeError('Cannot pick from an empty collection')
  }
  return collection[randomUint32n(collection.length)]
}

/**
 * Exact base-2 logarithm of a positive BigInt without IEEE-754 overflow.
 */
export const log2BigInt = (n) => {
  if (n <= 0n) return 0
  const hex = n.toString(16)
  const take = Math.min(hex.length, 13)
  const top = parseInt(hex.slice(0, take), 16)
  const remainingBits = (hex.length - take) * 4
  return Math.log2(top) + remainingBits
}

const popcount = (mask) => {
  let c = 0
  let m = mask
  while (m) {
    m &= m - 1
    c++
  }
  return c
}

/**
 * Filters a character set string by excluding ambiguous characters when enabled.
 */
export const filterAmbiguous = (chars, excludeAmbiguous) => {
  if (!excludeAmbiguous) return chars
  let out = ''
  for (let i = 0; i < chars.length; i++) {
    if (!AMBIGUOUS_CHARS.includes(chars[i])) out += chars[i]
  }
  return out
}

/**
 * Exact count of valid length-`len` strings over disjoint required sets `setSizes`,
 * where every required class appears at least once and class `forbiddenFirstIndex`
 * (if >= 0) cannot appear at index 0.
 *
 * Uses the Principle of Inclusion-Exclusion in exact BigInt arithmetic (matching
 * 1Password/spg char_strength.go).
 */
export const countValidPasswords = (len, setSizes, forbiddenFirstIndex = -1) => {
  const k = setSizes.length
  if (k === 0 || len < k) return 0n
  if (len === 1) {
    if (k !== 1) return 0n
    return forbiddenFirstIndex === 0 ? 0n : BigInt(setSizes[0])
  }

  const totalMasks = 1 << k
  let total = 0n

  for (let mask = 0; mask < totalMasks; mask++) {
    let restSize = 0
    let firstSize = 0
    for (let i = 0; i < k; i++) {
      if ((mask & (1 << i)) === 0) {
        restSize += setSizes[i]
        if (i !== forbiddenFirstIndex) {
          firstSize += setSizes[i]
        }
      }
    }
    if (firstSize === 0 || restSize === 0) continue
    const term = BigInt(firstSize) * (BigInt(restSize) ** BigInt(len - 1))
    total += popcount(mask) % 2 === 0 ? term : -term
  }

  return total
}

/**
 * Exact count of length-`rem` suffixes (no first-character restriction) using all classes
 * in `setSizes` while guaranteeing at least one character from every class whose bit is
 * set in `requiredMask`.
 */
const countSuffixCompletions = (rem, setSizes, requiredMask, cache) => {
  const k = setSizes.length
  const key = (rem << 5) | requiredMask
  if (cache.has(key)) return cache.get(key)

  let res = 0n
  if (rem === 0) {
    res = requiredMask === 0 ? 1n : 0n
    cache.set(key, res)
    return res
  }

  const reqCount = popcount(requiredMask)
  if (rem < reqCount) {
    cache.set(key, 0n)
    return 0n
  }

  let allSize = 0
  for (let i = 0; i < k; i++) allSize += setSizes[i]

  // Inclusion-exclusion over all submasks of requiredMask
  let total = 0n
  let sub = requiredMask
  while (true) {
    let omitted = 0
    for (let i = 0; i < k; i++) {
      if (sub & (1 << i)) omitted += setSizes[i]
    }
    const avail = allSize - omitted
    if (avail > 0) {
      const term = BigInt(avail) ** BigInt(rem)
      total += popcount(sub) % 2 === 0 ? term : -term
    }
    if (sub === 0) break
    sub = (sub - 1) & requiredMask
  }

  cache.set(key, total)
  return total
}

/**
 * Exact uniform sampler over constrained disjoint character sets via DP conditional
 * weighting. Runs in O(len * k * 2^k), never fails, and yields Pr(v) = 1 / |V| for
 * every valid password v.
 */
const sampleExactUniform = (len, requiredSets, forbiddenFirstIndex = -1) => {
  const k = requiredSets.length
  const setSizes = requiredSets.map((s) => s.length)
  const cache = new Map()
  let missingMask = (1 << k) - 1
  const out = new Array(len)

  for (let pos = 0; pos < len; pos++) {
    const rem = len - 1 - pos
    const weights = new Array(k)
    let totalWeight = 0n

    for (let i = 0; i < k; i++) {
      if (pos === 0 && i === forbiddenFirstIndex) {
        weights[i] = 0n
        continue
      }
      const nextMask = missingMask & ~(1 << i)
      const ways = countSuffixCompletions(rem, setSizes, nextMask, cache)
      const w = BigInt(setSizes[i]) * ways
      weights[i] = w
      totalWeight += w
    }

    let target = randomBigIntBelow(totalWeight)
    let chosenClass = 0
    for (let i = 0; i < k; i++) {
      if (target < weights[i]) {
        chosenClass = i
        break
      }
      target -= weights[i]
    }

    const setStr = requiredSets[chosenClass]
    out[pos] = setStr[randomUint32n(setStr.length)]
    missingMask &= ~(1 << chosenClass)
  }

  return out.join('')
}

/**
 * Uniform constrained password sampler:
 * 1. Fast path: 1Password/spg candidate rejection sampling (mathematically uniform).
 * 2. Fallback: exact DP combinatorial unranking (also mathematically uniform, 0% failure).
 */
export const sampleUniformConstrained = (len, requiredSets, forbiddenFirstIndex = -1) => {
  const k = requiredSets.length
  const setSizes = requiredSets.map((s) => s.length)
  const validCount = countValidPasswords(len, setSizes, forbiddenFirstIndex)
  if (validCount <= 0n) {
    throw new Error('Password policy has no valid combinations')
  }

  const fullPool = requiredSets.join('')
  const firstPool =
    forbiddenFirstIndex >= 0
      ? requiredSets.filter((_, idx) => idx !== forbiddenFirstIndex).join('')
      : fullPool

  // Map each character in fullPool to its class bit for O(1) policy checking
  const charClassBit = new Map()
  for (let i = 0; i < k; i++) {
    const bit = 1 << i
    const s = requiredSets[i]
    for (let j = 0; j < s.length; j++) {
      charClassBit.set(s[j], bit)
    }
  }

  const fullMask = (1 << k) - 1
  const candidate = new Array(len)

  for (let trial = 0; trial < MAX_REJECTION_TRIALS; trial++) {
    const c0 = firstPool[randomUint32n(firstPool.length)]
    candidate[0] = c0
    let seenMask = charClassBit.get(c0) || 0

    for (let pos = 1; pos < len; pos++) {
      const ch = fullPool[randomUint32n(fullPool.length)]
      candidate[pos] = ch
      seenMask |= charClassBit.get(ch) || 0
    }

    if (seenMask === fullMask) {
      return {
        password: candidate.join(''),
        validCount,
        entropyBits: log2BigInt(validCount),
        trials: trial + 1,
        method: 'rejection'
      }
    }
  }

  return {
    password: sampleExactUniform(len, requiredSets, forbiddenFirstIndex),
    validCount,
    entropyBits: log2BigInt(validCount),
    trials: MAX_REJECTION_TRIALS,
    method: 'exact-dp'
  }
}

/**
 * Mode 1: Random character password (1Password CharRecipe + Bitwarden best practices).
 */
export const generateRandomPassword = ({
  length = 16,
  uppercase = true,
  lowercase = true,
  numbers = true,
  symbols = true,
  excludeAmbiguous = true,
  noLeadingSymbol = true
} = {}) => {
  const enabledKeys = []
  if (uppercase) enabledKeys.push('uppercase')
  if (lowercase) enabledKeys.push('lowercase')
  if (numbers) enabledKeys.push('numbers')
  if (symbols) enabledKeys.push('symbols')

  if (enabledKeys.length === 0) {
    return null
  }

  const requiredSets = enabledKeys.map((key) =>
    key === 'symbols'
      ? BASE_CHAR_SETS.symbols
      : filterAmbiguous(BASE_CHAR_SETS[key], excludeAmbiguous)
  )

  const symIndex = enabledKeys.indexOf('symbols')
  const forbiddenFirstIndex =
    noLeadingSymbol && symIndex >= 0 && enabledKeys.length > 1 ? symIndex : -1

  const safeLength = Math.max(Number(length) || 16, requiredSets.length)
  const result = sampleUniformConstrained(safeLength, requiredSets, forbiddenFirstIndex)

  return {
    ...result,
    poolSize: requiredSets.reduce((sum, s) => sum + s.length, 0)
  }
}

/**
 * Mode 2: Memorable Passphrase (1Password Memorable / Bitwarden / BIP-39 Diceware).
 * Uses CSPRNG uniform word draws from the 2,048-word BIP-39 English dictionary (11 bits/word).
 */
export const generatePassphrase = ({
  wordCount = 6,
  separator = '-',
  capitalize = 'title',
  includeNumber = true
} = {}) => {
  const count = Math.min(Math.max(Number(wordCount) || 6, 3), 10)
  const words = new Array(count)
  for (let i = 0; i < count; i++) {
    words[i] = WORDLIST[randomUint32n(WORDLIST.length)]
  }

  let extraEntropy = 0

  if (capitalize === 'title') {
    // Deterministic formatting: improves readability & uppercase rules, adds 0 entropy bits
    for (let i = 0; i < count; i++) {
      words[i] = words[i][0].toUpperCase() + words[i].slice(1)
    }
  } else if (capitalize === 'randomOne') {
    // 1Password SPG style: uniformly pick 1 word to UPPERCASE -> +log2(count) bits
    const targetIdx = randomUint32n(count)
    words[targetIdx] = words[targetIdx].toUpperCase()
    extraEntropy += Math.log2(count)
  }

  if (includeNumber) {
    // Uniformly select 1 word and append a uniform digit 0-9 -> +log2(count * 10) bits
    const numWordIdx = randomUint32n(count)
    const digit = randomUint32n(10)
    words[numWordIdx] = `${words[numWordIdx]}${digit}`
    extraEntropy += Math.log2(count * 10)
  }

  let password = ''
  if (separator === 'digit') {
    for (let i = 0; i < count; i++) {
      if (i > 0) password += String(randomUint32n(10))
      password += words[i]
    }
    extraEntropy += (count - 1) * Math.log2(10)
  } else if (separator === 'smart') {
    // 1Password SPG style separator pool (10 digits + 6 web-safe symbols = 16 chars = 4 bits/gap)
    for (let i = 0; i < count; i++) {
      if (i > 0) password += SMART_SEPARATORS[randomUint32n(SMART_SEPARATORS.length)]
      password += words[i]
    }
    extraEntropy += (count - 1) * Math.log2(SMART_SEPARATORS.length)
  } else {
    const sep = separator === 'space' ? ' ' : separator
    password = words.join(sep)
  }

  const entropyBits = count * Math.log2(WORDLIST.length) + extraEntropy

  return {
    password,
    entropyBits,
    wordCount: count,
    dictionarySize: WORDLIST.length
  }
}

/**
 * Mode 3: Grouped Strong Password (Apple iCloud Keychain xxxxxx-xxxxxx-xxxxxx style).
 * Uses unambiguous alphanumeric pools with CSPRNG uniform constrained sampling so
 * grouped passwords are easy to read and type across devices without sacrificing entropy.
 */
export const generateGroupedPassword = ({
  groups = 3,
  groupSize = 6,
  uppercase = true,
  numbers = true
} = {}) => {
  const gCount = Math.min(Math.max(Number(groups) || 3, 2), 6)
  const gSize = Math.min(Math.max(Number(groupSize) || 6, 4), 8)
  const totalLen = gCount * gSize

  const requiredSets = [filterAmbiguous(BASE_CHAR_SETS.lowercase, true)]
  if (uppercase) requiredSets.push(filterAmbiguous(BASE_CHAR_SETS.uppercase, true))
  if (numbers) requiredSets.push(filterAmbiguous(BASE_CHAR_SETS.numbers, true))

  const result = sampleUniformConstrained(totalLen, requiredSets, -1)
  const chunks = []
  for (let i = 0; i < totalLen; i += gSize) {
    chunks.push(result.password.slice(i, i + gSize))
  }

  return {
    ...result,
    password: chunks.join('-'),
    rawLength: totalLen,
    poolSize: requiredSets.reduce((sum, s) => sum + s.length, 0)
  }
}

/**
 * Entropy-based strength rating aligned with 1Password / NIST SP 800-63B guidance.
 * Thresholds:
 * - < 45 bits: weak (1/4)
 * - 45..64 bits: fair (2/4)
 * - 65..89 bits: strong (3/4)
 * - >= 90 bits: very strong (4/4)
 */
export const evaluateStrength = (entropyBits) => {
  const bits = Math.max(0, Number(entropyBits) || 0)
  if (bits <= 0) {
    return { level: 0, label: '等待生成', colorVar: 'var(--strength-weak)', bits: 0 }
  }
  if (bits < 45) {
    return { level: 1, label: '较弱', colorVar: 'var(--strength-weak)', bits }
  }
  if (bits < 65) {
    return { level: 2, label: '一般', colorVar: 'var(--strength-mid)', bits }
  }
  if (bits < 90) {
    return { level: 3, label: '强', colorVar: 'var(--strength-strong)', bits }
  }
  return { level: 4, label: '极强', colorVar: 'var(--strength-strong)', bits }
}
