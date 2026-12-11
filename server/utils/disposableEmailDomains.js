// Best-effort, zero-dependency disposable-email heuristic: a hand-curated
// list of well-known throwaway-email domains. NOT exhaustive - new
// disposable-mail services appear constantly - and deliberately never blocks
// signup (see authController.js), only sets User.isDisposableEmail so it can
// be surfaced as a signal in the cyber-intelligence panel.
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'mailinator.net', 'mailinator2.com', 'guerrillamail.com',
  'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz', 'guerrillamailblock.com',
  '10minutemail.com', '10minutemail.net', '20minutemail.com', 'tempmail.com',
  'temp-mail.org', 'temp-mail.io', 'tempmailo.com', 'tempinbox.com',
  'yopmail.com', 'yopmail.net', 'yopmail.fr', 'cool.fr.nf',
  'throwawaymail.com', 'throwaway.email', 'sharklasers.com', 'trashmail.com',
  'trashmail.net', 'trashmail.me', 'dispostable.com', 'maildrop.cc',
  'getnada.com', 'fakeinbox.com', 'fakemailgenerator.com', 'mintemail.com',
  'mytemp.email', 'mohmal.com', 'moakt.com', 'emailondeck.com',
  'discard.email', 'discardmail.com', 'spamgourmet.com', 'spambog.com',
  'spamex.com', 'mailnesia.com', 'mailcatch.com', 'mailnull.com',
  'anonbox.net', 'anonymbox.com', 'burnermail.io', 'crazymailing.com',
  'deadaddress.com', 'despam.it', 'devnullmail.com', 'dodgeit.com',
  'dodgit.com', 'e4ward.com', 'emailtemporario.com.br', 'fastmail.tk',
  'filzmail.com', 'grandmasmail.com', 'harakirimail.com', 'ieatspam.eu',
  'incognitomail.com', 'jetable.org', 'kasmail.com', 'kaspop.com',
  'klzlk.com', 'lifebyfood.com', 'link2mail.net', 'litedrop.com',
  'lroid.com', 'mailexpire.com', 'mailforspam.com', 'mailimate.com',
  'mailin8r.com', 'mailinater.com', 'mailme.lv', 'mailmetrash.com',
  'mailmoat.com', 'mailscrap.com', 'mailslite.com', 'mailtemp.info',
  'mailtothis.com', 'mailzilla.com', 'mbx.cc', 'mega.zik.dj',
  'meltmail.com', 'messagebeamer.de', 'mierdamail.com', 'mt2015.com',
  'mx0.wwwnew.eu', 'mytrashmail.com', 'nepwk.com', 'nervmich.net',
  'no-spam.ws', 'nomail.xl.cx', 'nospam.ze.tc', 'nospamfor.us',
  'nowmymail.com', 'objectmail.com', 'obobbo.com', 'onewaymail.com',
  'pancakemail.com', 'pjjkp.com', 'pookmail.com', 'proxymail.eu',
  'punkass.com', 'putthisinyourspamdatabase.com', 'quickinbox.com', 'rcpt.at',
  'recode.me', 'recursor.net', 'regbypass.com', 'rejectmail.com',
  'rmqkr.net', 'rppkn.com', 'rtrtr.com', 'sendspamhere.com',
  'shieldedmail.com', 'shitmail.me', 'skeefmail.com', 'slopsbox.com',
  'smellfear.com', 'snakemail.com', 'sofimail.com', 'sogetthis.com',
  'soodonims.com', 'spam4.me', 'spamavert.com', 'spambob.com',
  'spamcannon.com', 'spamcorptastic.com', 'spamday.com', 'spamfree24.org',
  'spamherelots.com', 'spamhereplease.com', 'spamhole.com', 'spamify.com',
  'spammotel.com', 'spamobox.com', 'spamsalad.in', 'spamspot.com',
  'spamthis.co.uk', 'spamtrail.com', 'speed.1s.fr', 'suioe.com',
  'supergreatmail.com', 'suremail.info', 'tempemail.co.za', 'tempemail.com',
  'tempinbox.co.uk', 'thankyou2010.com', 'thisisnotmyrealemail.com', 'throam.com',
  'tilien.com', 'tmailinator.com', 'trash-amil.com', 'trash2009.com',
  'trashdevil.com', 'twinmail.de', 'tyldd.com', 'uggsrock.com',
  'wegwerfmail.de', 'wegwerfmail.net', 'wegwerfmail.org', 'wh4f.org',
  'whopy.com', 'willselfdestruct.com', 'winemaven.info', 'wronghead.com',
  'wuzup.net', 'wuzupmail.net', 'xagloo.com', 'xemaps.com',
  'xoxy.net', 'yeah.net', 'yogamaven.com', 'yuurok.com',
  'zippymail.info', 'zoemail.net', 'zomg.info',
]);

const isDisposableEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const domain = email.split('@')[1]?.toLowerCase().trim();
  return domain ? DISPOSABLE_EMAIL_DOMAINS.has(domain) : false;
};

module.exports = { DISPOSABLE_EMAIL_DOMAINS, isDisposableEmail };
