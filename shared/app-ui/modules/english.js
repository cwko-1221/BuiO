// 英文拼字 is built like 中文: one file serves both.
{
  const script = document.createElement('script');
  script.src = '/shared/app-ui/modules/chinese.js';
  document.head.append(script);
}
