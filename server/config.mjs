const key = process.env.RAZORPAY_KEY_ID;
const secret = process.env.RAZORPAY_KEY_SECRET;
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
if ((key || secret || webhookSecret) && !(key && secret && webhookSecret)) throw new Error('Configure all three Razorpay settings.');
const gateway = Boolean(key);
const demo = !gateway && process.env.DEMO_PAYMENTS !== 'false';
const secure = process.env.COOKIE_SECURE === 'true' || Boolean(key?.startsWith('rzp_live_'));
const gatewaySource = key?.startsWith('rzp_test_') ? 'razorpay-test' : 'razorpay';
export {key, secret, webhookSecret, gateway, demo, secure, gatewaySource};
