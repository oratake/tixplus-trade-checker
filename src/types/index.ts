// 公演情報
export interface ConcertInfo {
  cid: number;
  concert_id: number;
  group_id: number;
  tour_id: number;
  title: string;
  place: string;
  seat_type: string;
  concert_date: string;
  op_time: string;
  [key: string]: unknown;
}

// 公演日付情報
export interface ConcertDateInfo {
  year: string;
  date: string;
  week: string;
  openTime: string;
  startTime: string;
  [key: string]: unknown;
}

// 出品情報
export interface TradeEntry {
  mpid: number;
  tour_id: number;
  cid: number;
  ticket_type_id: number;
  ticket_publish_type: number;
  ticket_publish_type_label: string;
  trade_info: {
    total: number;
    serial: Record<string, boolean>;
    has_pattern: boolean;
  };
  [key: string]: unknown;
}

// 公演エントリ
export interface ConcertEntry {
  concert: ConcertInfo;
  concert_info: ConcertDateInfo;
  member_precedes: Record<string, TradeEntry> | TradeEntry[];
  trade_total: number;
  trade_status: number;
  trade_status_label: string;
  [key: string]: unknown;
}

// data-page JSONのprops
export interface PageProps {
  tourId: number;
  concertList: Record<string, ConcertEntry>;
  parentInfo: {
    parent: {
      tour_id: number;
      title: string;
      start_tour: string;
      end_tour: string;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// data-page JSON
export interface PageData {
  component: string;
  props: PageProps;
  url: string;
  version: string;
  [key: string]: unknown;
}

// 監視条件
export interface TradeCondition {
  concert_date: string;
  op_time: string;
  week: string;
  place: string;
  venue_name: string;
  seat_type: string;
  ticket_type: number;
  ticket_type_label: string;
  has_one_ticket: boolean;
}

// Fetch結果
export interface FetchResult {
  success: boolean;
  http_status: number;
  error_message?: string;
  concert_count: number;
  condition_count: number;
  one_ticket_count: number;
  conditions: TradeCondition[];
  tour_info: {
    tour_id: number;
    title: string;
    start_date: string;
    end_date: string;
  };
}
