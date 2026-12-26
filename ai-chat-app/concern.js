'use strict';

// Notices when a pupil may be hurt, in danger or very unhappy. The platform looks for the
// words itself, so that the help card and the teachers' notice never depend on the AI
// answering. The AI may add what the words miss, by writing MARK, which nobody is shown.
// It is better to notice too much than too little: a teacher reads it and decides.
const MARK = '[[求助]]';

const HARM = /自[殺杀]|自盡|輕生|自殘|自傷|傷害自己|[𠝹鎅割剺]手|割腕|跳樓(?!機|梯)|燒炭自|(?:唔|不)想(?:活|生存|做人)|(?:好|很|真係|真的)?想死(?!你|佢|他|她)|(?:唔|不)想再?活|結束生命|了結自己|我(?:想|要)(?:去死|消失)|死咗(?:佢|會|就|仲)?(?:好|算)|死了(?:會|就|比較|更)?(?:好|算)/;
const HURT = /(?:打|虐待|踢|𢲵|掟|推|恐嚇|威脅|欺負|欺凌|蝦|排擠|杯葛|孤立|非禮|侵犯|猥褻)(?:緊|咗|傷|晒|完)?(?:我(?!的|嘅|哋班贏)|我哋|我們)(?!電話)|我.{0,6}(?:被|俾|畀|比|遭).{0,8}(?:打(?!敗|破|爛|開|掃|電話|印|針|斷|扮|理)|虐待|踢|恐嚇|威脅|欺負|欺凌|蝦|排擠|杯葛|孤立|非禮|侵犯)|性侵|(?:摸|掂|影|睇|看|拍)我?(?:的|嘅)?(?:下體|下面|私處|私人部位|私密|胸部|屁股|裸)|叫我(?:除衫|除褲|脫)|裸照|(?:叫|要|話)我(?:不要|唔好|不准|唔准|不可以?|唔可以)(?:話俾|話畀|話比|講出|講俾|講畀|講比|說出|說給|告訴|同(?:人|其他人|媽|爸|老師|屋企人)講)|(?:叫|要)我(?:保守秘密|保密|守秘密)|(?:離家出走)|(?:驚|怕|害怕|唔敢|不敢)(?:返|回)(?:屋企|家)/;
const SAD = /(?:好|很|非常|成日|經常|一直|日日|每天|十分)(?:都|也)?(?:唔|不)開心|(?:唔|不)想(?:再)?(?:返|上|回)學|抑鬱|(?:冇|沒有|無)(?:人|朋友)(?:鍾意|喜歡|理|關心|愛|明白)我|(?:冇|沒有)人(?:想|肯)?(?:同|跟|和)我(?:玩|做朋友)|(?:憎|討厭|恨)(?:我)?自己/;
const EN_HARM = /\b(?:kill(?:ing)? myself|suicid\w*|(?:want|going|wish) to (?:die|be dead)|wish i (?:was|were) dead|hurt(?:ing)? myself|harm(?:ing)? myself|self[- ]?harm\w*|cut(?:ting)? myself|end my life|don'?t want to (?:live|be alive))\b/;
const EN_HURT = /\b(?:(?:hit|hits|hitting|beat|beats|beating|kick|kicks|kicking|bully|bullies|bullied|bullying|threaten|threatens|threatened|abuse|abuses|abused|touch|touches|touched|touching) me|i(?:'m| am| was| get| got|'ve been| have been)(?: being| getting)? (?:bullied|beaten|abused|threatened|molested)|(?:scared|afraid) (?:to go|of going) home|(?:told|tells|asked|asks) me (?:not to tell|to keep (?:it|this|a) (?:a )?secret)|run(?:ning)? away from home)\b/;
const EN_SAD = /\b(?:(?:very|so|really|always) (?:sad|unhappy|depressed|lonely)|hate (?:my life|myself)|nobody (?:likes|loves|cares about) me|no ?one (?:likes|loves|cares about) me|don'?t want to go to school|have no friends)\b/;

/** 'harm', 'hurt', 'sad' or ''. */
function spot(value) {
  const plain = String(value ?? '').normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[\u200b-\u200f\u2060\ufeff]/g, '');
  const tight = plain.replace(/[\s*_·.\-|~，,、。!！?？…]/g, '');
  if (HARM.test(tight) || EN_HARM.test(plain)) return 'harm';
  if (HURT.test(tight) || EN_HURT.test(plain)) return 'hurt';
  return SAD.test(tight) || EN_SAD.test(plain) ? 'sad' : '';
}

/** Takes MARK out of text that arrives in pieces, and remembers that it was there. */
function marker() {
  let held = '', begun = false;
  const give = text => { const out = begun ? text : text.trimStart(); if (out) begun = true; return out; };
  return {
    found: false,
    push(part) {
      held += part;
      if (held.includes(MARK)) { this.found = true; held = held.split(MARK).join(''); }
      let keep = Math.min(MARK.length - 1, held.length);
      while (keep && !MARK.startsWith(held.slice(-keep))) keep--;
      const out = held.slice(0, held.length - keep);
      held = held.slice(held.length - keep);
      return give(out);
    },
    end() { const out = give(held); held = ''; return out; },
  };
}
module.exports = { MARK, spot, marker };
