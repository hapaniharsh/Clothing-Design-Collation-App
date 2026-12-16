import { all } from './database.mjs';

export function walletPaymentName(data) {
  return data.package?.name || (data.items ?? []).map(item=>item.name).join(', ');
}

export function walletHistory(user, balance) {
  const entries = all(`
    SELECT id, description, amount, method, date, product_name AS productName, 'successful' AS status, NULL AS paymentData, rowid AS sequence
    FROM transactions WHERE user=? AND method IN ('wallet','admin adjustment')
    UNION ALL
    SELECT id, 'Wallet payment', -amount, 'wallet', date, '', status, data, NULL
    FROM payments WHERE user=? AND status IN ('pending','failed') AND json_extract(data,'$.method')='wallet'
    ORDER BY date DESC, sequence DESC
  `, user, user);

  return entries.map(({paymentData,sequence,...entry})=>{
    const kind = entry.method==='wallet' ? 'purchase' : entry.amount<0 ? 'adjustment'
      : /^refund\b/i.test(entry.description) ? 'refund' : 'added';
    const productName = paymentData ? walletPaymentName(JSON.parse(paymentData))
      : entry.productName || (kind==='purchase' && entry.description!=='Design purchase' ? entry.description : '');
    const recorded = {...entry,kind,productName,remainingBalance:balance};
    if (entry.status==='successful') balance -= entry.amount;
    return recorded;
  });
}
