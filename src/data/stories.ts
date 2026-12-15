import type { Story, WriterName } from '../types/story';

export const WRITERS: WriterName[] = ['Senior Writer', 'Mayvin', 'Wanxiang'];

export const INITIAL_CLAIMED_STORIES: Story[] = [
  {
    id: 2,
    headline:
      'KL Hawkers Warn Kopi Prices May Rise by 30 Sen Next Month Amid Bean Shortage',
    preview:
      'Traditional kopitiam operators cite a 22% jump in Robusta wholesale costs and higher condensed milk prices.',
    source: 'SinChewDaily',
    sourceDomain: 'sinchew.com.my',
    lang: 'ZH',
    langLabel: 'Translated from ZH',
    time: '25 mins ago',
    trendTopic: 'Economy',
    claimedBy: 'Mayvin',
    claimedAt: '18 mins ago',
    bullets: [
      'The Kuala Lumpur & Selangor Coffeeshop Owners Association warned that a cup of kopi O or kopi susu could increase by 20 to 30 sen starting next month.',
      'Suppliers attribute the hike to prolonged dry weather in major Robusta-producing regions, driving raw bean import costs up by over 20%.',
      'Several veteran hawkers in Pudu and Cheras said they are absorbing costs for now but cannot rule out adjustments if dairy prices climb further.',
    ],
    originalHeadline:
      '咖啡豆短缺成本飙升 吉隆坡茶室业者预警下月咖啡或涨价30仙',
    originalExcerpt: [
      '（吉隆坡讯）受全球罗布斯塔（Robusta）咖啡豆主产区持续干旱及炼奶原料上涨影响，隆雪咖啡茶餐室公会指出，部分传统茶室或从下月起将每杯咖啡乌或咖啡冰价格调涨20至30仙。',
      '多名在半山芭与蕉赖经营超过二十年的茶室业者表示，目前仍尽量自行吸纳约22%的批发涨幅，但若下批来货成本继续攀升，将不得不微调售价以维持日常营运。',
    ],
    publishedTimestamp: 'Today · 09:29 MYT',
  },
  {
    id: 4,
    headline:
      'Driver Caught on Dashcam Reversing Down LDP Highway Exit Sparks Online Outrage',
    preview:
      'The reckless manoeuvre near Kelana Jaya forced two oncoming vehicles to swerve onto the emergency lane.',
    source: 'ChinaPress',
    sourceDomain: 'chinapress.com.my',
    lang: 'ZH',
    langLabel: 'Translated from ZH',
    time: '1 hr ago',
    trendTopic: 'Viral Trend',
    claimedBy: 'Wanxiang',
    claimedAt: '45 mins ago',
    bullets: [
      'A 28-second dashcam clip showing a white sedan reversing against traffic along an LDP highway exit ramp has drawn widespread condemnation.',
      'Netizens urged traffic police to issue an immediate summons, noting that the driver endangered multiple motorists during evening peak hours.',
      "Petaling Jaya police confirmed they are reviewing the footage to identify the vehicle's registration number.",
    ],
    originalHeadline:
      '白沙罗大道出口惊现倒车司机 行车记录仪画面曝光引网民怒批',
    originalExcerpt: [
      '（八打灵再也讯）社交媒体近日流传一段长约28秒的行车记录仪视频，显示一辆白色轿车在白蒲大道（LDP）靠近格拉那再也出口匝道处逆向倒车，导致后方两辆轿车紧急闪避至紧急车道。',
      '八打灵再也警方证实已接获相关画面投报，交通调查及执法组正核查车牌号码并追查涉事司机下落，同时呼吁目击车主提供更清晰片段协助调查。',
    ],
    publishedTimestamp: 'Today · 08:52 MYT',
  },
];
