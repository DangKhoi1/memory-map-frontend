"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VN_PROVINCES_2025 = void 0;
exports.lookupVietnamProvince = lookupVietnamProvince;
// 34 đơn vị hành chính cấp tỉnh sau sáp nhập 2025 kèm tên cũ tương ứng
exports.VN_PROVINCES_2025 = [
    { nameNew: "Hà Nội", nameOld: "Hà Nội", lat: 21.0285, lng: 105.8542 },
    { nameNew: "TP. Hồ Chí Minh", nameOld: "TP.HCM · Bình Dương · Bà Rịa - Vũng Tàu", lat: 10.7769, lng: 106.7009 },
    { nameNew: "Hải Phòng", nameOld: "Hải Phòng · Hải Dương", lat: 20.8449, lng: 106.6881 },
    { nameNew: "Đà Nẵng", nameOld: "Đà Nẵng · Quảng Nam", lat: 16.0544, lng: 108.2022 },
    { nameNew: "Cần Thơ", nameOld: "Cần Thơ · Sóc Trăng · Hậu Giang", lat: 10.0452, lng: 105.7469 },
    { nameNew: "Huế", nameOld: "Thừa Thiên Huế", lat: 16.4637, lng: 107.5909 },
    { nameNew: "Quảng Ninh", nameOld: "Quảng Ninh", lat: 21.0064, lng: 107.2925 },
    { nameNew: "Bắc Ninh", nameOld: "Bắc Ninh · Bắc Giang", lat: 21.1861, lng: 106.0763 },
    { nameNew: "Phú Thọ", nameOld: "Phú Thọ · Vĩnh Phúc · Hòa Bình", lat: 21.3227, lng: 105.402 },
    { nameNew: "Thái Nguyên", nameOld: "Thái Nguyên · Bắc Kạn", lat: 21.5672, lng: 105.8252 },
    { nameNew: "Tuyên Quang", nameOld: "Tuyên Quang · Hà Giang", lat: 21.8236, lng: 105.2142 },
    { nameNew: "Lào Cai", nameOld: "Lào Cai · Yên Bái", lat: 22.4809, lng: 103.9755 },
    { nameNew: "Lai Châu", nameOld: "Lai Châu", lat: 22.3864, lng: 103.4703 },
    { nameNew: "Điện Biên", nameOld: "Điện Biên", lat: 21.386, lng: 103.023 },
    { nameNew: "Sơn La", nameOld: "Sơn La", lat: 21.3256, lng: 103.9188 },
    { nameNew: "Cao Bằng", nameOld: "Cao Bằng", lat: 22.6663, lng: 106.2578 },
    { nameNew: "Lạng Sơn", nameOld: "Lạng Sơn", lat: 21.8537, lng: 106.7615 },
    { nameNew: "Hưng Yên", nameOld: "Hưng Yên · Thái Bình", lat: 20.6464, lng: 106.0511 },
    { nameNew: "Ninh Bình", nameOld: "Ninh Bình · Hà Nam · Nam Định", lat: 20.2506, lng: 105.9745 },
    { nameNew: "Thanh Hóa", nameOld: "Thanh Hóa", lat: 19.8067, lng: 105.7852 },
    { nameNew: "Nghệ An", nameOld: "Nghệ An", lat: 18.6796, lng: 105.6813 },
    { nameNew: "Hà Tĩnh", nameOld: "Hà Tĩnh", lat: 18.3559, lng: 105.8877 },
    { nameNew: "Quảng Trị", nameOld: "Quảng Trị · Quảng Bình", lat: 16.8163, lng: 107.1003 },
    { nameNew: "Quảng Ngãi", nameOld: "Quảng Ngãi · Kon Tum", lat: 15.1214, lng: 108.8044 },
    { nameNew: "Gia Lai", nameOld: "Gia Lai · Bình Định", lat: 13.9833, lng: 108.0 },
    { nameNew: "Đắk Lắk", nameOld: "Đắk Lắk · Phú Yên", lat: 12.6667, lng: 108.05 },
    { nameNew: "Khánh Hòa", nameOld: "Khánh Hòa · Ninh Thuận", lat: 12.2388, lng: 109.1967 },
    { nameNew: "Lâm Đồng", nameOld: "Lâm Đồng · Bình Thuận · Đắk Nông", lat: 11.9404, lng: 108.4583 },
    { nameNew: "Đồng Nai", nameOld: "Đồng Nai · Bình Phước", lat: 10.9574, lng: 106.8427 },
    { nameNew: "Tây Ninh", nameOld: "Tây Ninh · Long An", lat: 11.3352, lng: 106.1099 },
    { nameNew: "Đồng Tháp", nameOld: "Đồng Tháp · Tiền Giang", lat: 10.4938, lng: 105.6882 },
    { nameNew: "Vĩnh Long", nameOld: "Vĩnh Long · Bến Tre · Trà Vinh", lat: 10.2537, lng: 105.9722 },
    { nameNew: "An Giang", nameOld: "An Giang · Kiên Giang", lat: 10.3864, lng: 105.4352 },
    { nameNew: "Cà Mau", nameOld: "Cà Mau · Bạc Liêu", lat: 9.1527, lng: 105.1961 },
];
function quickDistSq(lat1, lng1, lat2, lng2) {
    const dLat = lat1 - lat2;
    const dLng = (lng1 - lng2) * Math.cos(((lat1 + lat2) * Math.PI) / 360);
    return dLat * dLat + dLng * dLng;
}
function lookupVietnamProvince(latitude, longitude) {
    if (latitude === null || longitude === null)
        return null;
    // Ngoài phạm vi địa lý Việt Nam
    if (latitude < 8.0 || latitude > 23.6 || longitude < 102.0 || longitude > 110.2) {
        return { provinceNew: "Ngoài Việt Nam", provinceOld: "Quốc tế" };
    }
    let best = exports.VN_PROVINCES_2025[0];
    let bestDist = Infinity;
    for (const p of exports.VN_PROVINCES_2025) {
        const d = quickDistSq(latitude, longitude, p.lat, p.lng);
        if (d < bestDist) {
            bestDist = d;
            best = p;
        }
    }
    return {
        provinceNew: best.nameNew,
        provinceOld: best.nameOld,
    };
}
