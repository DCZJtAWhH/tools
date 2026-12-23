export const passwordGenerator = {
  name: '密码生成器',
  path: '/tools/password-generator',
  description: '在线批量生成十条随机密码，支持自定义长度范围、字符类型、必含字符和排除字符。配置保存在当前浏览器。',
  summary: '设置长度、必含字符和排除字符，批量生成密码。',
  icon: 'tabler:key',
};

export const jsonFormatter = {
  name: 'JSON 格式化',
  path: '/tools/json-formatter',
  description: '在浏览器内格式化、压缩和校验 JSON，保留原始键顺序、重复键、数字和转义写法。',
  summary: '格式化、压缩和校验 JSON，仅调整字符串以外的空白。',
  icon: 'tabler:braces',
};

export const tools = [passwordGenerator, jsonFormatter];
