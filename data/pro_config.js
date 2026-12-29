/* =====================================================================
   CẤU HÌNH GÓI MIỄN PHÍ 35% / PRO 65% & THANH TOÁN VIETQR
   Chỉnh trực tiếp tại đây trước khi đưa lên web!
   Lưu ý bảo mật: hiện tại là khóa giao diện (preview trên máy). Khi deploy
   chính thức, bạn có thể chuyển 65% dữ liệu PRO lên Cloudflare Workers /
   Netlify Functions + SePay/PayOS để khóa cứng chống F12 hoàn toàn.
   ===================================================================== */
window.IELTS_PRO_CONFIG = {
  // 0. Công tắc khóa 65%: false = Mở 100% để test web; đổi thành true khi bắt đầu khóa để bán
  paywallEnabled: false,

  // 1. Thông tin ngân hàng VietQR (hãy thay bằng STK thật của bạn trước khi deploy!)
  bank: {
    bankId: 'VCB',                  // Mã NH VietQR: VCB, MB, TCB, ACB, BIDV, VPB, TPB, ICB...
    bankName: 'Vietcombank (VCB)',
    accountNo: '0123456789',        // <-- Thay STK thật của bạn tại đây
    accountName: 'TRAN THI HONG MY',// <-- Thay tên chủ TK in hoa không dấu
    transferPrefix: 'IELTSPRO',     // Tiền tố nội dung chuyển khoản
    contactNote: 'Zalo hỗ trợ & nhận mã: 09xx.xxx.xxx'
  },

  // 2. Các gói nâng cấp PRO (65% còn lại)
  plans: [
    {
      id: '3m',
      name: 'Gói 3 Tháng · 3-Month Pass',
      price: 249000,
      label: '249.000đ',
      tag: 'Ôn cấp tốc · Fast',
      desc: 'Mở khóa 100% trong 90 ngày · Full access for 90 days'
    },
    {
      id: '1y',
      name: 'Gói 1 Năm · 1-Year PRO',
      price: 499000,
      label: '499.000đ',
      tag: 'Tiết kiệm ⭐ Best',
      desc: 'Chỉ ~41k/tháng · Full 12-month access + 2026 updates'
    }
  ],

  // 3. Cấu hình "Mồi Câu Vàng" mở MIỄN PHÍ (~35% bài tinh hoa nhất mọi kỹ năng)
  freeModules: [
    'M01', 'M02', 'M05', 'M06', // Vol 0 Nền tảng tinh hoa (4)
    'M07', 'M09',               // Vol 1 Listening: 6 bẫy & Bản đồ (2)
    'M13', 'M14',               // Vol 2 Reading: Paraphrase & T/F/NG (2)
    'M20', 'M23',               // Vol 3 Task 1: Overview & Process/Maps (2)
    'M28', 'M29',               // Vol 4 Task 2: PEEL & Band 6→8.5 (2)
    'M35', 'M37',               // Vol 5 Speaking: Phát âm & thử 3/25 Cue Cards (2)
    'M40'                       // Vol 6 Mock 1: Listening + thử 10 câu Tự chấm (1) -> Tổng: 15/42 = 35.7%
  ],
  hotFreeModules: ['M06', 'M09', 'M14', 'M28', 'M29', 'M37', 'M40'],
  partialModules: {
    M37: {
      mode: 'cue3',
      badge: 'THỬ 3 THẺ',
      desc: 'Bạn vừa xem miễn phí phương pháp Tái chế 6 câu chuyện + 3/25 Cue Cards đầu tiên! Nâng cấp PRO để mở trọn 22 Cue Cards còn lại. · Unlock all 22 remaining Band 8.0+ Cue Cards.'
    },
    M40: {
      mode: 'mock10',
      badge: 'THỬ 10 CÂU',
      desc: 'Bạn vừa trải nghiệm đề Listening & Phiếu tự chấm 10 câu đầu của Full Mock Test 1! Nâng cấp PRO để mở trọn bộ Reading, Writing, Speaking & Mock Test 2. · Unlock full 80-question Auto-Grader & Mock Test 2.'
    }
  },
  freeHotIds: ['ht1', 'ht2', 'ht3'],           // 3 / 10 chủ đề Hot 2026
  freeGames: ['match', 'vietlish', 'lightning', 'wheel'], // Cả 4 đều mở chạm; 2 game sau là dùng thử freemium!
  freeLightningLimit: 3,                       // 3 câu dùng thử ở Thử Thách 30s
  freeWheelSpinsPerDay: 2,                     // 2 lượt quay miễn phí/ngày ở Vòng Quay Speaking
  freeMockGraderLimit: 10,                     // Q1–Q10 Listening miễn phí ở M40 Auto-Grader
  freeVocabLimit: 140,                         // 140 / 398 thẻ từ vựng
  freeTask1Limit: 9,                           // T1-01 .. T1-09 (9 / 25)
  freeTask2Limit: 18,                          // T2-01 .. T2-18 (18 / 53)
  freeScriptsLimit: 7,                         // 7 / 20 Audio Scripts
  freeCueLimit: 9,                             // 9 / 25 Cue Cards

  // 4. Mã kích hoạt PRO dùng thử (không phân biệt hoa/thường)
  // Thay hoặc bổ sung mã riêng cho từng học viên sau khi nhận chuyển khoản!
  demoCodes: ['IELTSPRO2026', 'MYCLASSPRO', 'VIP90BAND']
};
