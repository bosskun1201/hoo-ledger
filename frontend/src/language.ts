// The only stored preference. A language change re-renders the same React tree, keeping demo edits.
export type Language = 'en' | 'ko'
const preference = 'hoo-ledger.language'
function preferred(): Language {
  try {
    return localStorage.getItem(preference) === 'ko' ? 'ko' : 'en'
  } catch {
    return 'en'
  }
}
export let language = preferred()
export const t = (en: string, ko: string) => (language === 'ko' ? ko : en)
export function setLanguage(value: Language) {
  language = value
  try {
    localStorage.setItem(preference, value)
  } catch {
    /* session-only preference */
  }
}
export function monthLabel(month: string, short = false) {
  return new Intl.DateTimeFormat(t('en-US', 'ko-KR'), {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
    timeZone: 'UTC',
  }).format(new Date(month + '-01'))
}

// Both adapters expose the same Korean validation messages. Translate at the presentation boundary.
const messages: Record<string, string> = {
  '연결을 확인해 주세요.': 'Check your connection.',
  '세션이 만료되었습니다. 다시 로그인해 주세요.': 'Your session expired. Please sign in again.',
  '요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.':
    'Unable to complete the request. Please try again.',
  '시작일은 종료일보다 늦을 수 없습니다.': 'The start date must be on or before the end date.',
  '하위 태그를 상위 태그로 지정할 수 없습니다.': 'A child tag cannot be its own ancestor.',
  '하위 태그를 먼저 이동하거나 삭제하세요.': 'Move or delete the child tags first.',
  '자기 자신을 상위 태그로 지정할 수 없습니다.': 'A tag cannot be its own parent.',
  '상위 태그를 확인하세요.': 'Check the parent tag.',
  '태그 이름은 1~40자로 입력하세요.': 'Use 1 to 40 characters for the tag name.',
  '태그 이름을 입력하세요.': 'Enter a tag name.',
  '태그 색상은 #과 여섯 자리 색상 코드로 입력하세요.': 'Use a six-digit hex color starting with #.',
  '검색할 태그를 확인하세요.': 'Check the selected tags.',
  '선택한 태그를 확인하세요.': 'Check the selected tags.',
  '같은 태그를 여러 번 연결할 수 없습니다.': 'Select each tag only once.',
  '비어 있거나 중복된 태그는 연결할 수 없습니다.': 'Remove duplicate or empty tags.',
  '거래와 같은 유형의 태그를 선택하세요.': 'Choose tags that match the transaction type.',
  '같은 유형의 상위 태그를 선택하세요.': 'The parent tag must have the same type.',
  '태그의 수입·지출 유형은 변경할 수 없습니다.': 'A saved tag cannot change type.',
  '태그 유형은 수입 또는 지출이어야 합니다.': 'Choose income or expense for the tag.',
  '정기 거래의 수입·지출 구분은 변경할 수 없습니다.': 'A saved schedule cannot change type.',
  '이메일 또는 비밀번호를 확인해 주세요.': 'Check your email and password.',
  '이미 가입된 이메일입니다.': 'That email is already registered.',
  '비밀번호는 8자 이상, UTF-8 기준 72바이트 이하로 입력하세요.':
    'Use at least 8 characters and at most 72 UTF-8 bytes for the password.',
  '이메일 형식이 올바르지 않습니다.': 'Enter a valid email address.',
  '거래일은 오늘까지의 날짜로 입력하세요.': 'Choose today or a past date.',
  '금액은 1원 이상 15자리 이하의 정수로 입력하세요.':
    'Use a positive whole won amount with up to 15 digits.',
  '상호명은 1~100자로 입력하세요.': 'Use 1 to 100 characters for the name.',
  '메모는 500자 이내로 입력하세요.': 'Keep the note under 501 characters.',
  '상호명과 거래 날짜, 금액을 확인하세요.': 'Check the name, transaction date and amount.',
  '수입 또는 지출을 선택하세요.': 'Choose income or expense.',
  '월간 또는 연간 주기를 선택하세요.': 'Choose monthly or yearly.',
  '정기결제 이름을 입력하세요.': 'Enter a schedule name.',
  '정기결제 이름은 1~100자로 입력하세요.': 'Use 1 to 100 characters for the schedule name.',
  '정기결제 시작일을 입력하세요.': 'Enter a start date.',
  '정기결제 시작일을 확인하세요.': 'Check the start date.',
  '결제 기준일은 1~31일로 입력하세요.': 'Choose a day from 1 to 31.',
  '예상 잔액 기준일은 오늘부터 1년 이내로 선택해 주세요.': 'Forecasts can cover up to one year from today.',
  '조회 기간의 시작일과 종료일을 확인해 주세요.': 'Check the date range.',
  '입력 항목과 날짜·금액 형식을 확인해 주세요.': 'Check the fields, dates and amounts.',
  '중복된 값이 있거나 연결할 수 없는 항목입니다.': 'Check for duplicates or invalid links.',
  '요청한 항목을 찾을 수 없습니다.': 'Item not found.',
  '정기결제를 찾을 수 없습니다.': 'Schedule not found.',
  '태그를 찾을 수 없습니다.': 'Tag not found.',
  '거래를 찾을 수 없습니다.': 'Transaction not found.',
  '각 항목에 서로 다른 열을 연결하세요.': 'Use a different column for each field.',
  '메모에는 별도의 열을 연결하세요.': 'Use a separate column for the note.',
  '열 개수가 첫 줄과 다릅니다.': 'Column count differs from the header.',
  '열 개수, 유형, 상호명과 메모를 확인하세요.': 'Check the column count, type, name and note.',
  '거래일을 YYYY-MM-DD 형식으로 확인하세요.': 'Use YYYY-MM-DD for the transaction date.',
  '거래일을 확인하세요.': 'Check the transaction date.',
  'CSV 파일의 형식을 확인하세요.': 'Check the CSV format.',
  'CSV 파일의 쉼표와 따옴표를 확인하세요.': 'Check commas and quotes in the CSV file.',
  'CSV 파일이 비어 있습니다.': 'The CSV file is empty.',
  'CSV 파일 크기는 1 MiB까지 허용됩니다.': 'Choose a file up to 1 MiB.',
  '열 연결과 가져올 거래가 있는지 확인하세요.': 'Check the column mapping and rows to import.',
  '첫 줄에는 중복되거나 비어 있는 열 이름이 없어야 합니다.':
    'Use unique, nonempty column names in the first row.',
  '한 번에 1,000행까지 가져올 수 있습니다.': 'Import up to 1,000 rows at a time.',
  '저장 조건을 충족하지 않아 이 행을 취소했습니다.': 'This row could not be saved.',
  '가져올 수 있습니다.': 'Ready to import.',
  '이 파일에서 이미 가져온 행입니다.': 'This row was already imported from this file.',
  '저장했습니다.': 'Saved.',
}
export const message = (value: string) => t(messages[value] ?? value, value)
