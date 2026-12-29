import type { ItemStatus, ItemType, Poi, Role } from "@/types";

export const CATEGORIES = ["证件", "电子产品", "书籍", "水杯", "钥匙", "衣物", "其他"] as const;

export const COLOR_SWATCHES: Record<string, string> = {
  黑色: "#1F2937",
  白色: "#F8FAFC",
  蓝色: "#2563EB",
  粉色: "#F472B6",
  灰色: "#94A3B8",
  绿色: "#10B981",
  红色: "#EF4444",
  黄色: "#F59E0B",
  紫色: "#8B5CF6",
  银色: "#CBD5E1",
};

export const COLORS = Object.keys(COLOR_SWATCHES);

export const CAMPUS_POIS: Poi[] = [
  { name: "图书馆", lat: 30.2749, lng: 120.1291 },
  { name: "第一教学楼", lat: 30.2759, lng: 120.1276 },
  { name: "第二教学楼", lat: 30.2768, lng: 120.1258 },
  { name: "中心食堂", lat: 30.2737, lng: 120.1268 },
  { name: "学生活动中心", lat: 30.2729, lng: 120.1286 },
  { name: "东区宿舍", lat: 30.2716, lng: 120.1312 },
  { name: "西区宿舍", lat: 30.273, lng: 120.1242 },
  { name: "风雨操场", lat: 30.2776, lng: 120.1297 },
  { name: "体育馆", lat: 30.2785, lng: 120.1318 },
  { name: "实验楼", lat: 30.2763, lng: 120.1234 },
  { name: "南门", lat: 30.2704, lng: 120.1271 },
  { name: "北门", lat: 30.2799, lng: 120.1263 },
  { name: "咖啡书屋", lat: 30.2742, lng: 120.1305 },
  { name: "行政楼", lat: 30.278, lng: 120.1246 },
];

// 地图覆盖范围：经纬度在本地示意图上的映射保持一致
export const MAP_BOUNDS = {
  minLat: 30.27,
  maxLat: 30.28,
  minLng: 120.123,
  maxLng: 120.132,
  width: 1200,
  height: 700,
};

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  LOST: "失物",
  FOUND: "拾物",
};

export const ITEM_STATUS_META: Record<
  ItemStatus,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" | "primary" }
> = {
  PENDING: { label: "待审核", tone: "warning" },
  ACTIVE: { label: "寻找中", tone: "primary" },
  RESOLVED: { label: "已解决", tone: "success" },
  EXPIRED: { label: "已归档", tone: "neutral" },
  REJECTED: { label: "已下架", tone: "danger" },
};

export const CLAIM_STATUS_LABEL: Record<string, string> = {
  PENDING: "待核验",
  VERIFIED: "已通过",
  REJECTED: "未通过",
  LOCKED: "已锁定",
};

export const CLAIM_CODE_STATUS_LABEL: Record<string, string> = {
  ISSUED: "可交接",
  USED: "已核销",
  EXPIRED: "已过期",
};

export const ROLE_LABEL: Record<Role, string> = {
  student: "同学",
  admin: "管理员",
};

export const TIME_WINDOWS = [
  { label: "24 小时", value: 24 },
  { label: "7 天", value: 168 },
  { label: "30 天", value: 720 },
];

export const REPORT_REASONS = [
  "信息不真实",
  "包含联系方式",
  "图片与描述不符",
  "疑似广告或诈骗",
  "其他违规内容",
];

export const DEMO_ACCOUNTS = [
  { label: "学生演示账号", student_no: "2024001", password: "Test@1234" },
  { label: "管理员账号", student_no: "admin", password: "Admin@123" },
];
