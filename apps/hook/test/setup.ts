// Every spawned hook inherits this, so no test sends a request to Intuition's index by accident.
process.env['ARP_FAILURE_LINES'] = 'off';
// Nor puts the sharing question into a request, or starts a send: `share-ask.test.ts` turns it on (task 126).
process.env['ARP_SHARE_AUTO'] = 'off';
// Nor reads ARP's x402 feed: `x402-at-pay.unit.test.ts` hands its reads a fake fetch (task 157).
process.env['ARP_X402_FEED'] = 'off';
// Nor asks PayCheck for a range: `paycheck.test.ts` hands its reads a fake fetch or a local server (task 164).
process.env['ARP_PAYCHECK'] = 'off';
