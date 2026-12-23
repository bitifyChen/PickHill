import { siteConfig } from '@/config/site'
import { getBookingPayment } from '@/config/bookingPayment'
import { BOOKING_STATUSES, SLOTS } from '@/domain/constants'
import { formatTwd, getOrderAdjustment } from '@/domain/pricing'

const ink = '#172b24'
const muted = '#536760'
const line = '#d8e1dc'
const accent = '#1b4938'
const pageInset = 28
const columns = ['項目', '單價', '數量', '小計']

const money = (value) => Number.isFinite(value) ? formatTwd(value) : '未記錄'
const quotePending = (item) => item.pricingMode === 'quote' &&
  (item.quotedAmount === '' || item.quotedAmount == null)

function detailRow(name, price, quantity, subtotal, category) {
  return [
    { stack: [
      ...(category ? [{ text: category, color: muted, fontSize: 8, margin: [0, 0, 0, 2] }] : []),
      { text: name },
    ] },
    { text: price, alignment: 'right' },
    { text: quantity, alignment: 'center' },
    { text: subtotal, alignment: 'right' },
  ]
}

function extraRows(booking) {
  const rows = []
  for (const item of booking.addOns || []) {
    const perPerson = item.billingUnit === 'perPerson'
    rows.push(detailRow(
      item.name,
      item.pricingMode === 'quote' ? '議價' : money(item.unitPrice),
      perPerson ? `${booking.attendeeCount} 人` : '1 筆',
      quotePending(item) ? '待報價' : money(item.subtotal),
      '附加服務',
    ))
  }
  for (const item of booking.equipment || []) {
    rows.push(detailRow(
      item.chargeLabel ? `${item.name}（${item.chargeLabel}）` : item.name,
      item.pricingMode === 'quote' ? '議價' : money(item.unitPrice),
      String(item.quantity ?? '未記錄'),
      quotePending(item) ? '待報價' : money(item.subtotal),
      '器材',
    ))
  }
  return rows
}

function detailTable(title, rows, topMargin = 0) {
  return {
    margin: [0, topMargin, 0, 0],
    table: {
      widths: ['*', 72, 60, 82],
      headerRows: 2,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
      body: [
        [{ text: title, colSpan: 4, fontSize: 13, color: accent, margin: [-8, 0, 0, 0] }, {}, {}, {}],
        columns.map((text, index) => ({
          text, fillColor: '#f3f6f4', color: accent,
          alignment: ['left', 'right', 'center', 'right'][index],
        })),
        ...rows,
      ],
    },
    layout: {
      hLineWidth: (index) => index < 2 ? 0 : index === 2 ? 1 : 0.5,
      hLineColor: (index) => index === 2 ? accent : line,
      vLineWidth: () => 0,
      paddingLeft: () => 8, paddingRight: () => 8,
      paddingTop: () => 5, paddingBottom: () => 5,
    },
  }
}

function paymentSummary(booking, pendingPricing, canPay) {
  if (booking.status === 'void') return ['訂單原總額', '此訂單已作廢。']
  if (pendingPricing) {
    return ['目前試算', '部分項目仍待報價。']
  }
  if (!Number.isFinite(booking.finalTotal)) return ['訂單總額', '請先向森丘確認付款金額。']
  if (booking.finalTotal === 0) return ['訂單總額', '此訂單無須付款。']
  if (booking.payment?.amount >= booking.finalTotal) {
    return ['訂單總額', '已確認全額到帳。']
  }
  if (canPay) return ['應付總額', '請依應付總額一次匯款。']
  return ['訂單總額', '請與森丘核對付款紀錄。']
}

function transferDetails(bookingPayment) {
  const { accountName, bankName, branchName, bankCode, accountNumber } = bookingPayment
  const fields = [
    ['匯款銀行名稱', [bankName, branchName].filter(Boolean).join(' ')],
    ['銀行代號', bankCode],
    ['戶名', accountName],
    ['帳號', accountNumber],
  ]
  return [
    {
      stack: fields.map(([label, text]) => ({
        columns: [{ width: 76, text: `${label}：`, color: muted }, { width: '*', text: text || '—' }],
        margin: [0, 0, 0, 2],
      })),
      margin: [0, 4, 0, 0],
    },
    {
      text: '匯款完成後，請將匯款日期、時間及帳號末五碼傳給森丘，以便人工對帳。',
      fontSize: 9, color: muted, margin: [0, 5, 0, 0],
    },
  ]
}

function paymentState(booking) {
  const pendingPricing = booking.pricingIncomplete ||
    [...(booking.addOns || []), ...(booking.equipment || [])].some(quotePending)
  const canPay = !pendingPricing && booking.status !== 'void' && !booking.payment && !booking.paidAt &&
    Number.isFinite(booking.finalTotal) && booking.finalTotal > 0
  return { pendingPricing, canPay }
}

export function buildBookingPdf(booking, payment) {
  const paidAmount = booking.payment?.amount ?? 0
  const slot = SLOTS.find(({ id }) => id === booking.slotId)
  const status = BOOKING_STATUSES[booking.status]
  const { pendingPricing, canPay } = paymentState(booking)
  const [totalLabel, paymentText] = paymentSummary(booking, pendingPricing, canPay)
  const transfers = canPay ? transferDetails(payment) : []
  const extras = extraRows(booking)
  const venuePrice = money(booking.venueCalculatedPrice)
  const adjusted = getOrderAdjustment(booking)
  const field = (label, value) => ({
    stack: [
      { text: label, color: muted, fontSize: 9, margin: [0, 0, 0, 3] },
      { text: String(value || '未記錄') },
    ],
  })
  const amountLine = (label, value, style = {}) => ({
    columns: [{ text: label, color: style.color }, { text: value, alignment: 'right', ...style }],
    margin: [0, 0, 0, 4],
  })
  const contact = siteConfig.lineUrl ? {
    text: `透過 LINE 聯絡森丘（${siteConfig.lineId}）`,
    link: siteConfig.lineUrl,
    color: accent,
    decoration: 'underline',
    margin: [0, 6, 0, 0],
  } : null

  return {
    info: { title: `${siteConfig.name} 訂單確認單`, author: siteConfig.englishName },
    pageSize: 'A4',
    pageMargins: [pageInset, pageInset, pageInset, 32],
    defaultStyle: { font: 'NotoSansTC', fontSize: 10, color: ink, lineHeight: 1.18 },
    footer: (page, count) => ({
      columns: [
        { text: `${siteConfig.englishName}  |  ${siteConfig.name}` },
        { text: `${page} / ${count}`, alignment: 'right' },
      ],
      margin: [pageInset, 8, pageInset, 0], fontSize: 8, color: muted,
    }),
    content: [
      {
        columns: [
          { stack: [
            { text: siteConfig.englishName, fontSize: 25, color: accent, margin: [0, 0, 0, 2] },
            { text: siteConfig.name, fontSize: 13 },
          ] },
          { alignment: 'right', stack: [
            { text: '訂單確認單', fontSize: 22, margin: [0, 0, 0, 5] },
            { text: '訂單編號', fontSize: 9, color: muted },
            { text: booking.id, fontSize: 9 },
          ] },
        ],
        columnGap: 18,
        margin: [0, 0, 0, 10],
      },
      {
        table: { widths: ['*'], body: [[{
          fillColor: '#edf4ef',
          stack: [
            { columns: [field('場地', booking.venueName), field('預約日期', booking.date), field('時段', slot && `${slot.label} ${slot.time}`)], columnGap: 12 },
            { columns: [field('訂購人', booking.customer?.name), field('參加人數', booking.attendeeCount && `${booking.attendeeCount} 人`), field('訂單狀態', status?.label)], columnGap: 12, margin: [0, 8, 0, 0] },
          ],
        }]] },
        layout: {
          hLineWidth: () => 0, vLineWidth: () => 0,
          paddingLeft: () => 12, paddingRight: () => 12,
          paddingTop: () => 9, paddingBottom: () => 9,
        },
        margin: [0, 0, 0, 12],
      },
      detailTable('場地費用', [detailRow(booking.venueName || '場地預約', venuePrice, '1 場', venuePrice)]),
      ...(extras.length ? [detailTable('附加項目與器材', extras, 9)] : []),
      {
        unbreakable: true,
        margin: [0, 14, 0, 0],
        columns: [
          { width: '*', stack: [
            { text: transfers.length ? '匯款資訊' : '付款資訊', fontSize: 12, color: accent, margin: [0, 0, 0, 5] },
            { text: paymentText, fontSize: 9, color: muted },
            ...(canPay && booking.paymentDeadline ? [{ text: `付款期限  ${booking.paymentDeadline}`, color: accent, margin: [0, 5, 0, 0] }] : []),
            ...transfers,
            ...(contact ? [contact] : []),
          ] },
          { width: 194, stack: [
            ...(adjusted ? [
              amountLine(adjusted < 0 ? '原價合計' : '明細合計', money(booking.calculatedSubtotal), adjusted < 0 ? { color: muted, decoration: 'lineThrough' } : {}),
              amountLine(adjusted < 0 ? '優惠折扣' : '加價調整', `${adjusted < 0 ? '-' : '+'}${money(Math.abs(adjusted))}`, adjusted < 0 ? { color: '#27674c' } : {}),
            ] : []),
            { text: totalLabel, fontSize: 11, color: accent, alignment: 'right', margin: [0, adjusted ? 4 : 0, 0, 0] },
            { text: money(booking.finalTotal), fontSize: 25, color: accent, alignment: 'right' },
            { text: '新臺幣 TWD', fontSize: 8, color: muted, alignment: 'right' },
            ...(booking.payment && booking.status !== 'void' ? [
              { ...amountLine('已收款', money(paidAmount)), margin: [0, 9, 0, 0] },
            ] : []),
          ] },
        ],
        columnGap: 24,
      },
    ],
  }
}

export async function downloadBookingPdf(booking) {
  const payment = paymentState(booking).canPay ? await getBookingPayment() : null
  const { default: pdfMake } = await import('pdfmake/build/pdfmake')
  const fontUrl = new URL(`${import.meta.env.BASE_URL}fonts/NotoSansTC-Regular.otf`, window.location.origin).href
  pdfMake.setUrlAccessPolicy(url => url === fontUrl)
  pdfMake.addFonts({ NotoSansTC: { normal: { url: fontUrl, cache: true } } })
  const fileId = String(booking.id).replace(/[^a-zA-Z0-9_-]+/g, '_')
  await pdfMake.createPdf(buildBookingPdf(booking, payment)).download(`PickHill-訂單-${fileId}.pdf`)
}
