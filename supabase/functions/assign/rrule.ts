// rrule là gói CommonJS nên Deno không thấy export có tên.
import rrule from "npm:rrule@2.8.1";

export const RRule = rrule.RRule;
