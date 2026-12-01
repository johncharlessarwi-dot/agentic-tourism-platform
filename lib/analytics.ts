export type EnquiryStatus = "new" | "contacted" | "quoted" | "booked" | "lost";
export type EnquiryMetricInput = { destination: string; travellers: number; status: EnquiryStatus };
export type EnquiryAnalytics = {
  totalEnquiries: number;
  bookedEnquiries: number;
  conversionRate: number;
  totalTravellers: number;
  statusCounts: Record<EnquiryStatus, number>;
  topDestinations: { destination: string; enquiries: number }[];
};

function ownArrayItem(records: unknown[], index: number): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(records, String(index));
  if (!descriptor || !Object.hasOwn(descriptor, "value")) {
    throw new Error("Invalid enquiry dataset");
  }
  return descriptor.value;
}

export function aggregateEnquiryMetrics(records: EnquiryMetricInput[]): EnquiryAnalytics {
  if (!Array.isArray(records) || records.length > 100_000) throw new Error("Invalid enquiry dataset size");
  const totalEnquiries = records.length;
  const validStatuses = new Set<EnquiryStatus>(["new", "contacted", "quoted", "booked", "lost"]);
  const statusCounts: Record<EnquiryStatus, number> = { new: 0, contacted: 0, quoted: 0, booked: 0, lost: 0 };
  const destinationCounts = new Map<string, { label: string; enquiries: number }>();
  let totalTravellers = 0;

  // Use own indexed data properties rather than the array iterator. This rejects
  // sparse/accessor-backed entries without invoking an untrusted getter.
  for (let index = 0; index < totalEnquiries; index += 1) {
    const record = ownArrayItem(records, index);
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        (Object.getPrototypeOf(record) !== Object.prototype && Object.getPrototypeOf(record) !== null)) {
      throw new Error("Invalid enquiry record");
    }
    // Analytics may receive records assembled outside the typed application path.
    // Read own data properties only so getters and inherited values are never trusted.
    const ownDataValue = (key: keyof EnquiryMetricInput): unknown => {
      const descriptor = Object.getOwnPropertyDescriptor(record, key);
      return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
    };
    const status = ownDataValue("status");
    const travellers = ownDataValue("travellers");
    const destinationValue = ownDataValue("destination");
    if (!validStatuses.has(status as EnquiryStatus) ||
        typeof travellers !== "number" || !Number.isSafeInteger(travellers) || travellers < 1 || travellers > 100 ||
        typeof destinationValue !== "string" || !destinationValue.trim() || destinationValue.length > 160 ||
        /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(destinationValue)) {
      throw new Error("Invalid enquiry record");
    }
    const statusValue = status as EnquiryStatus;
    statusCounts[statusValue] += 1;
    totalTravellers += travellers;
    const destination = destinationValue.trim().replace(/\s+/g, " ");
    if (destination) {
      const key = destination.toLocaleLowerCase();
      const previous = destinationCounts.get(key);
      destinationCounts.set(key, { label: previous?.label ?? destination, enquiries: (previous?.enquiries ?? 0) + 1 });
    }
  }

  const bookedEnquiries = statusCounts.booked;
  const topDestinations = [...destinationCounts.values()]
    .map(({ label, enquiries }) => ({ destination: label, enquiries }))
    .sort((a, b) => b.enquiries - a.enquiries || a.destination.localeCompare(b.destination))
    .slice(0, 5);

  return {
    totalEnquiries,
    bookedEnquiries,
    conversionRate: totalEnquiries === 0 ? 0 : Number(((bookedEnquiries / totalEnquiries) * 100).toFixed(1)),
    totalTravellers,
    statusCounts,
    topDestinations
  };
}
