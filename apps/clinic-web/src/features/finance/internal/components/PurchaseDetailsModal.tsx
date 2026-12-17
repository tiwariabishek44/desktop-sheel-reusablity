"use client";

import { Modal, ModalBody } from "@/shared/ui/workspace-primitives";
import { type Purchase, type PurchaseLine, formatDateShort, formatNpr } from "@/features/finance/internal/lib/domain";
import styles from "./PurchaseDetailsModal.module.css";
import { Table, TableWrap, Td, Th, Tr } from "@/shared/ui/ClinicTable";

function lineUnitPrice(line: PurchaseLine): number | null {
  if (line.rate != null) return line.rate;
  if (!line.quantity) return null;
  return line.amount / line.quantity;
}

function parseLegacyDiscount(note?: string): number | null {
  if (!note) return null;
  const match = note.match(/(?:\(Includes Rs ([\d,]+) discount\)|Includes Rs ([\d,]+) discount)$/);
  if (!match) return null;
  const discountValue = Number((match[1] ?? match[2] ?? "0").replace(/,/g, ""));
  return Number.isFinite(discountValue) ? discountValue : null;
}

interface PurchaseDetailsModalProps {
  purchase: Purchase | null;
  onClose: () => void;
}

export default function PurchaseDetailsModal({ purchase, onClose }: PurchaseDetailsModalProps) {
  if (!purchase) return null;

  const discount = purchase.discount ?? parseLegacyDiscount(purchase.note);

  return (
    <Modal title="Purchase details" onClose={onClose} maxWidth={860}>
      <ModalBody as="div" className={styles.body}>
        <section aria-label="Purchase summary" className={styles.summaryGrid}>
          <div className={styles.summaryItem}><span>Date</span><strong>{formatDateShort(purchase.date)}</strong></div>
          <div className={styles.summaryItem}><span>Invoice</span><strong>{purchase.invoiceNo || "Not recorded"}</strong></div>
          <div className={`${styles.summaryItem} ${styles.supplier}`}><span>Supplier</span><strong>{purchase.supplierName}</strong></div>
          <div className={`${styles.summaryItem} ${styles.total}`}><span>Total amount</span><strong>{formatNpr(purchase.totalAmount)}</strong></div>
          {discount != null ? <div className={`${styles.summaryItem} ${styles.discount}`}><span>Discount</span><strong>{formatNpr(discount)}</strong></div> : null}
        </section>

        {purchase.correctsPurchaseId ? (
          <p className={styles.correctionNotice}>
            This invoice is a corrected replacement for a previous purchase record.
            {purchase.correctionReason ? ` Reason: ${purchase.correctionReason}` : ""}
          </p>
        ) : null}

        <section className={styles.itemsSection}>
          <div className={styles.sectionHeading}><h3>Purchased items</h3><span>{purchase.lines.length} {purchase.lines.length === 1 ? "item" : "items"}</span></div>
          <TableWrap>
            <Table style={{ minWidth: "34rem" }}>
              <thead>
                <Tr><Th>Product</Th><Th align="right">Qty</Th><Th align="right">Unit price</Th><Th align="right">Subtotal</Th></Tr>
              </thead>
              <tbody>
                {purchase.lines.map((line, idx) => {
                  const unitPrice = lineUnitPrice(line);
                  return (
                    <Tr key={idx}>
                      <Td style={{ fontWeight: 550 }}>{line.productName}</Td><Td align="right">{line.quantity}</Td><Td align="right">{unitPrice == null ? "—" : formatNpr(unitPrice)}</Td><Td align="right" style={{ fontWeight: 550 }}>{formatNpr(line.amount)}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        </section>

        {purchase.note ? <section className={styles.notes}><h3>Notes</h3><p>{purchase.note}</p></section> : null}
      </ModalBody>
    </Modal>
  );
}
