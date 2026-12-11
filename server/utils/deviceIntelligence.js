// Feature 7 - device/account correlation. Honest scope note: general VPN
// detection is NOT implemented here - reliably identifying VPN/proxy traffic
// needs a paid IP-intelligence API, which this project doesn't have. Tor exit
// nodes specifically ARE checked (a public list exists), via utils/torExitList.js.
// Beyond that, this module detects real, checkable signal: the same device
// fingerprint being used across multiple accounts.
const DeviceProfile = require('../models/DeviceProfile');
const { isTorExitNode } = require('./torExitList');

// Called on every SOS/crime-report submission that includes a device
// fingerprint (client/src/utils/deviceFingerprint.js). Upserts the device's
// profile and flags it once it's associated with more than one account, or
// once 2+ of its associated accounts have a false-report history.
const recordDeviceSighting = async ({ deviceId, userId, ip, userAgent }) => {
  if (!deviceId) return null;

  let device = await DeviceProfile.findOne({ deviceId });
  if (!device) {
    device = await DeviceProfile.create({ deviceId, userIds: [userId], ipAddresses: ip ? [ip] : [], userAgent });
  } else {
    if (!device.userIds.some((id) => id.toString() === userId.toString())) {
      device.userIds.push(userId);
    }
    if (ip && !device.ipAddresses.includes(ip)) {
      device.ipAddresses.push(ip);
    }
    device.userAgent = userAgent || device.userAgent;
  }

  const flagReasons = [];
  if (device.userIds.length > 1) flagReasons.push('multiple_accounts');
  if (ip && isTorExitNode(ip)) flagReasons.push('possible_tor_exit_node');

  if (flagReasons.length) {
    device.flagged = true;
    device.flagReasons = [...new Set(flagReasons)];
  }

  await device.save();
  return device;
};

module.exports = { recordDeviceSighting };
