import type { FetchResult, PageData, TradeCondition, TradeEntry } from '../types/index.js';

const TARGET_URL = 'https://trade.tixplus.jp/artists/tour/15257';
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * 対象ページをfetchしてdata-page JSONを抽出する
 */
export async function fetchPage(): Promise<PageData> {
  const response = await fetch(TARGET_URL, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const html = await response.text();
  return extractPageData(html);
}

/**
 * HTMLからdata-page属性のJSONを抽出する
 */
export function extractPageData(html: string): PageData {
  const match = html.match(/data-page="([^"]+)"/);
  if (!match || !match[1]) {
    throw new Error('data-page attribute not found in HTML');
  }

  // HTML entityをデコード
  const jsonStr = decodeHtmlEntities(match[1]);

  if (!jsonStr) {
    throw new Error('Failed to decode data-page JSON');
  }

  return JSON.parse(jsonStr) as PageData;
}

/**
 * HTML entityをデコードする
 */
export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

/**
 * 会場名をtitleから抽出する
 * 例: "【18:00開演】あなぶきアリーナ香川" → "あなぶきアリーナ香川"
 */
export function extractVenueName(title: string): string {
  // 【...】の部分を除去
  return title.replace(/【[^】]*】/, '').trim();
}

/**
 * Fetch結果を構造化する
 * 各監視条件 (公演日+時間+会場+席種+チケット種別) について、
 * 複数の出品エントリが存在する場合、どれか1つでも1枚があれば true とする
 */
export function parseFetchResult(pageData: PageData): FetchResult {
  const props = pageData.props;
  const concertList = props.concertList;
  const parentInfo = props.parentInfo?.parent;

  // 監視条件をキーで集約
  const conditionMap = new Map<string, TradeCondition>();
  let oneTicketCount = 0;

  for (const key of Object.keys(concertList)) {
    const entry = concertList[key];
    if (!entry) continue;

    const concert = entry.concert;
    const concertInfo = entry.concert_info;
    const memberPrecedes = entry.member_precedes;

    // member_precedesを配列に正規化
    let tradeEntries: TradeEntry[] = [];
    if (Array.isArray(memberPrecedes)) {
      tradeEntries = memberPrecedes;
    } else if (memberPrecedes && typeof memberPrecedes === 'object') {
      tradeEntries = Object.values(memberPrecedes);
    }

    for (const tradeEntry of tradeEntries) {
      const serial = tradeEntry.trade_info?.serial ?? {};
      const hasOneTicket = '1' in serial;

      // 監視条件のキーを生成
      const conditionKey = [
        concert.concert_date,
        concert.op_time,
        concert.place,
        concert.seat_type,
        tradeEntry.ticket_publish_type,
      ].join('|');

      const existing = conditionMap.get(conditionKey);
      if (existing) {
        // 既存の条件: 1枚があれば true に更新
        if (hasOneTicket) {
          existing.has_one_ticket = true;
        }
      } else {
        // 新規の条件
        conditionMap.set(conditionKey, {
          concert_date: concert.concert_date,
          op_time: concert.op_time,
          week: concertInfo.week,
          place: concert.place,
          venue_name: extractVenueName(concert.title),
          seat_type: concert.seat_type,
          ticket_type: tradeEntry.ticket_publish_type,
          ticket_type_label: tradeEntry.ticket_publish_type_label,
          has_one_ticket: hasOneTicket,
        });
      }
    }
  }

  // 集約後の条件を配列に変換
  const conditions = Array.from(conditionMap.values());
  oneTicketCount = conditions.filter(c => c.has_one_ticket).length;

  return {
    success: true,
    http_status: 200,
    concert_count: Object.keys(concertList).length,
    condition_count: conditions.length,
    one_ticket_count: oneTicketCount,
    conditions,
    tour_info: {
      tour_id: props.tourId,
      title: parentInfo?.title ?? '',
      start_date: parentInfo?.start_tour ?? '',
      end_date: parentInfo?.end_tour ?? '',
    },
  };
}

/**
 * 安全にfetchして結果を返す
 */
export async function fetchWithResult(): Promise<FetchResult> {
  try {
    const pageData = await fetchPage();
    return parseFetchResult(pageData);
  } catch (error) {
    return {
      success: false,
      http_status: 0,
      error_message: error instanceof Error ? error.message : String(error),
      concert_count: 0,
      condition_count: 0,
      one_ticket_count: 0,
      conditions: [],
      tour_info: {
        tour_id: 15257,
        title: '',
        start_date: '',
        end_date: '',
      },
    };
  }
}
