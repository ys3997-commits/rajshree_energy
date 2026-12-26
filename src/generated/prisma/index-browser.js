
Object.defineProperty(exports, "__esModule", { value: true });

const {
  Decimal,
  objectEnumValues,
  makeStrictEnum,
  Public,
  getRuntime,
  skip
} = require('./runtime/index-browser.js')


const Prisma = {}

exports.Prisma = Prisma
exports.$Enums = {}

/**
 * Prisma Client JS version: 5.22.0
 * Query Engine version: 605197351a3c8bdd595af2d2a9bc3025bca48ea2
 */
Prisma.prismaVersion = {
  client: "5.22.0",
  engine: "605197351a3c8bdd595af2d2a9bc3025bca48ea2"
}

Prisma.PrismaClientKnownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientKnownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)};
Prisma.PrismaClientUnknownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientUnknownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientRustPanicError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientRustPanicError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientInitializationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientInitializationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientValidationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientValidationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.NotFoundError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`NotFoundError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.Decimal = Decimal

/**
 * Re-export of sql-template-tag
 */
Prisma.sql = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`sqltag is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.empty = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`empty is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.join = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`join is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.raw = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`raw is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.validator = Public.validator

/**
* Extensions
*/
Prisma.getExtensionContext = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.getExtensionContext is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.defineExtension = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.defineExtension is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}

/**
 * Shorthand utilities for JSON filtering
 */
Prisma.DbNull = objectEnumValues.instances.DbNull
Prisma.JsonNull = objectEnumValues.instances.JsonNull
Prisma.AnyNull = objectEnumValues.instances.AnyNull

Prisma.NullTypes = {
  DbNull: objectEnumValues.classes.DbNull,
  JsonNull: objectEnumValues.classes.JsonNull,
  AnyNull: objectEnumValues.classes.AnyNull
}



/**
 * Enums
 */

exports.Prisma.TransactionIsolationLevel = makeStrictEnum({
  ReadUncommitted: 'ReadUncommitted',
  ReadCommitted: 'ReadCommitted',
  RepeatableRead: 'RepeatableRead',
  Serializable: 'Serializable'
});

exports.Prisma.StaffScalarFieldEnum = {
  id: 'id',
  name: 'name',
  role: 'role',
  passwordHash: 'passwordHash',
  pageKeys: 'pageKeys',
  collectionSalesExecs: 'collectionSalesExecs',
  salesEngineSalesExecs: 'salesEngineSalesExecs',
  saleOrderSalesExecs: 'saleOrderSalesExecs',
  purchaseOrderSalesExecs: 'purchaseOrderSalesExecs',
  ageingReportSalesExecs: 'ageingReportSalesExecs',
  customerLedgerSalesExecs: 'customerLedgerSalesExecs',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.RelationLoadStrategy = {
  query: 'query',
  join: 'join'
};

exports.Prisma.EditPassScalarFieldEnum = {
  id: 'id',
  staffId: 'staffId',
  pageKey: 'pageKey',
  startsAt: 'startsAt',
  endsAt: 'endsAt',
  note: 'note',
  revokedAt: 'revokedAt',
  createdAt: 'createdAt'
};

exports.Prisma.LoginSessionScalarFieldEnum = {
  id: 'id',
  staffId: 'staffId',
  loggedInAt: 'loggedInAt',
  loggedOutAt: 'loggedOutAt',
  lastSeenAt: 'lastSeenAt'
};

exports.Prisma.TransporterScalarFieldEnum = {
  id: 'id',
  name: 'name',
  ownerName: 'ownerName',
  ownerContactNumber1: 'ownerContactNumber1',
  ownerContactNumber2: 'ownerContactNumber2',
  email: 'email',
  city: 'city',
  state: 'state',
  openingDue: 'openingDue',
  gstMethod: 'gstMethod',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.TransporterGstMethodHistoryScalarFieldEnum = {
  id: 'id',
  transporterId: 'transporterId',
  gstMethod: 'gstMethod',
  effectiveFrom: 'effectiveFrom',
  createdAt: 'createdAt'
};

exports.Prisma.OriginOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.QualityOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.PortOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  state: 'state',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SaleExecutiveOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  commissionPerMt: 'commissionPerMt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SaleExecutiveCommissionRateScalarFieldEnum = {
  id: 'id',
  saleExecutiveOptionId: 'saleExecutiveOptionId',
  effectiveFrom: 'effectiveFrom',
  commissionPerMt: 'commissionPerMt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CityOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  state: 'state',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.StateOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SectorOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DealingCompanyOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.IndirectExpenseOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.GovernmentTaxOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DocumentOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  slug: 'slug',
  kind: 'kind',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DocumentEntryScalarFieldEnum = {
  id: 'id',
  name: 'name',
  kind: 'kind',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.MemberDocumentScalarFieldEnum = {
  id: 'id',
  memberId: 'memberId',
  documentEntryId: 'documentEntryId',
  remarks: 'remarks',
  expiryDate: 'expiryDate',
  fileName: 'fileName',
  fileMime: 'fileMime',
  fileData: 'fileData',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.OwnerOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.QualityClassScalarFieldEnum = {
  id: 'id',
  originId: 'originId',
  domestic: 'domestic',
  qualityOptionId: 'qualityOptionId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CustomerScalarFieldEnum = {
  id: 'id',
  name: 'name',
  category: 'category',
  active: 'active',
  ownerName: 'ownerName',
  ownerContact: 'ownerContact',
  purchaserName: 'purchaserName',
  purchaserContact: 'purchaserContact',
  purchaserRole: 'purchaserRole',
  paymentInChargeName: 'paymentInChargeName',
  paymentInChargeContact: 'paymentInChargeContact',
  paymentInChargeRole: 'paymentInChargeRole',
  accountantName: 'accountantName',
  accountantContact: 'accountantContact',
  factoryContactName: 'factoryContactName',
  factoryContactContact: 'factoryContactContact',
  factoryContactRole: 'factoryContactRole',
  email: 'email',
  city: 'city',
  state: 'state',
  creditDays: 'creditDays',
  sector: 'sector',
  saleExecutive: 'saleExecutive',
  dealById: 'dealById',
  approachForFunds: 'approachForFunds',
  dealingCompany: 'dealingCompany',
  tcsCalculationBasis: 'tcsCalculationBasis',
  openingDue: 'openingDue',
  due: 'due',
  plannedCollectionCallDate: 'plannedCollectionCallDate',
  collectionFollowUp1: 'collectionFollowUp1',
  collectionFollowUp2: 'collectionFollowUp2',
  collectionFollowUp3: 'collectionFollowUp3',
  collectionThrough: 'collectionThrough',
  plannedSaleCallDate: 'plannedSaleCallDate',
  saleFollowUp1: 'saleFollowUp1',
  saleFollowUp2: 'saleFollowUp2',
  saleFollowUp3: 'saleFollowUp3',
  offerPrice: 'offerPrice',
  offerFreight: 'offerFreight',
  smsType: 'smsType',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CustomerTcsBasisHistoryScalarFieldEnum = {
  id: 'id',
  customerId: 'customerId',
  basis: 'basis',
  effectiveFrom: 'effectiveFrom',
  createdAt: 'createdAt'
};

exports.Prisma.VegScalarFieldEnum = {
  id: 'id',
  customerId: 'customerId',
  name: 'name',
  mobile: 'mobile',
  role: 'role',
  paymentBasis: 'paymentBasis',
  amount: 'amount',
  beginDate: 'beginDate',
  stopDate: 'stopDate',
  active: 'active',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.VesselScalarFieldEnum = {
  id: 'id',
  vesselName: 'vesselName',
  qualityClassId: 'qualityClassId',
  portId: 'portId',
  active: 'active',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.OrderScalarFieldEnum = {
  id: 'id',
  poNumber: 'poNumber',
  orderType: 'orderType',
  customerId: 'customerId',
  orderDate: 'orderDate',
  portId: 'portId',
  creditDays: 'creditDays',
  qualityClassId: 'qualityClassId',
  rate: 'rate',
  finalRate: 'finalRate',
  quantity: 'quantity',
  numberOfLorries: 'numberOfLorries',
  deliveryTerms: 'deliveryTerms',
  orderById: 'orderById',
  dispatchedOrder: 'dispatchedOrder',
  closingQuantity: 'closingQuantity',
  orderStatus: 'orderStatus',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.PurchaseOrderScalarFieldEnum = {
  id: 'id',
  poNumber: 'poNumber',
  orderType: 'orderType',
  importerId: 'importerId',
  vesselId: 'vesselId',
  orderDate: 'orderDate',
  qualityClassId: 'qualityClassId',
  rate: 'rate',
  finalRate: 'finalRate',
  tcsCalculationBasis: 'tcsCalculationBasis',
  doCalculationAsPer: 'doCalculationAsPer',
  handlingCharge: 'handlingCharge',
  doRate: 'doRate',
  blockAmount: 'blockAmount',
  quantity: 'quantity',
  dispatchedOrder: 'dispatchedOrder',
  closingQuantity: 'closingQuantity',
  orderStatus: 'orderStatus',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DispatchScalarFieldEnum = {
  id: 'id',
  dispatchNumber: 'dispatchNumber',
  poNumber: 'poNumber',
  purchasePoNumber: 'purchasePoNumber',
  vesselId: 'vesselId',
  dispatchDate: 'dispatchDate',
  dispatchedQuantity: 'dispatchedQuantity',
  lorryNumber: 'lorryNumber',
  dispatchTerms: 'dispatchTerms',
  freight: 'freight',
  transporterId: 'transporterId',
  importerId: 'importerId',
  receivingQuantity: 'receivingQuantity',
  receiptDate: 'receiptDate',
  receiptStatus: 'receiptStatus',
  softCopyStatus: 'softCopyStatus',
  entryInTally: 'entryInTally',
  reconciled: 'reconciled',
  biltyHardCopy: 'biltyHardCopy',
  transportInvoiceNo: 'transportInvoiceNo',
  transporterInvoiceQty: 'transporterInvoiceQty',
  invoiceHardCopy: 'invoiceHardCopy',
  transportEntryInTally: 'transportEntryInTally',
  saleInvoiceNumber: 'saleInvoiceNumber',
  purchaseInvoiceNumber: 'purchaseInvoiceNumber',
  purchaseChecklistCompletedAt: 'purchaseChecklistCompletedAt',
  saleChecklistCompletedAt: 'saleChecklistCompletedAt',
  transportChecklistCompletedAt: 'transportChecklistCompletedAt',
  reconciliationCompletedAt: 'reconciliationCompletedAt',
  createdByStaffId: 'createdByStaffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DispatchCorrectionScalarFieldEnum = {
  id: 'id',
  transactionType: 'transactionType',
  dispatchId: 'dispatchId',
  orderId: 'orderId',
  purchaseOrderId: 'purchaseOrderId',
  message: 'message',
  status: 'status',
  snapshot: 'snapshot',
  createdByStaffId: 'createdByStaffId',
  taggedStaffId: 'taggedStaffId',
  resolvedAt: 'resolvedAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.PaymentScalarFieldEnum = {
  id: 'id',
  date: 'date',
  customerId: 'customerId',
  transporterId: 'transporterId',
  investmentCompanyId: 'investmentCompanyId',
  bankAccountId: 'bankAccountId',
  createdByStaffId: 'createdByStaffId',
  direction: 'direction',
  amount: 'amount',
  doVesselId: 'doVesselId',
  doPurchaseOrderId: 'doPurchaseOrderId',
  doStatus: 'doStatus',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.DiscountScalarFieldEnum = {
  id: 'id',
  date: 'date',
  customerId: 'customerId',
  transporterId: 'transporterId',
  investmentCompanyId: 'investmentCompanyId',
  createdByStaffId: 'createdByStaffId',
  status: 'status',
  amount: 'amount',
  coalOrigin: 'coalOrigin',
  remarks: 'remarks',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SalesCommissionPaymentScalarFieldEnum = {
  id: 'id',
  date: 'date',
  saleExecutive: 'saleExecutive',
  amount: 'amount',
  remarks: 'remarks',
  createdByStaffId: 'createdByStaffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.VegPaymentScalarFieldEnum = {
  id: 'id',
  date: 'date',
  vegId: 'vegId',
  createdByStaffId: 'createdByStaffId',
  amount: 'amount',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.VegDiscountScalarFieldEnum = {
  id: 'id',
  date: 'date',
  vegId: 'vegId',
  createdByStaffId: 'createdByStaffId',
  status: 'status',
  amount: 'amount',
  remarks: 'remarks',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BillScalarFieldEnum = {
  id: 'id',
  approvalNo: 'approvalNo',
  date: 'date',
  invoiceIssuedBy: 'invoiceIssuedBy',
  invoiceAmount: 'invoiceAmount',
  approverName: 'approverName',
  remark: 'remark',
  status: 'status',
  reviewRemark: 'reviewRemark',
  accountVoucherNo: 'accountVoucherNo',
  reviewedAt: 'reviewedAt',
  staffId: 'staffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BillFileScalarFieldEnum = {
  id: 'id',
  billId: 'billId',
  fileName: 'fileName',
  fileMime: 'fileMime',
  fileData: 'fileData',
  sortOrder: 'sortOrder',
  createdAt: 'createdAt'
};

exports.Prisma.InvestmentCompanyScalarFieldEnum = {
  id: 'id',
  name: 'name',
  openingDue: 'openingDue',
  remark: 'remark',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.InvestmentOpenDueScalarFieldEnum = {
  id: 'id',
  companyId: 'companyId',
  amount: 'amount',
  dueDate: 'dueDate',
  remark: 'remark',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.InvestmentPeriodScalarFieldEnum = {
  id: 'id',
  name: 'name',
  startDate: 'startDate',
  endDate: 'endDate',
  sortOrder: 'sortOrder',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.InvestmentPeriodValueScalarFieldEnum = {
  id: 'id',
  companyId: 'companyId',
  periodId: 'periodId',
  amount: 'amount',
  interest: 'interest',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BankAccountTypeOptionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BankAccountScalarFieldEnum = {
  id: 'id',
  accountName: 'accountName',
  accountTypeId: 'accountTypeId',
  bankName: 'bankName',
  openingBalance: 'openingBalance',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BankTransferScalarFieldEnum = {
  id: 'id',
  date: 'date',
  paidAccountId: 'paidAccountId',
  receivedAccountId: 'receivedAccountId',
  amount: 'amount',
  createdByStaffId: 'createdByStaffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.BookExpenseScalarFieldEnum = {
  id: 'id',
  date: 'date',
  paidAccountId: 'paidAccountId',
  indirectExpenseId: 'indirectExpenseId',
  direction: 'direction',
  amount: 'amount',
  particular: 'particular',
  createdByStaffId: 'createdByStaffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.TaxExpenseScalarFieldEnum = {
  id: 'id',
  date: 'date',
  paidAccountId: 'paidAccountId',
  governmentTaxId: 'governmentTaxId',
  direction: 'direction',
  amount: 'amount',
  particular: 'particular',
  createdByStaffId: 'createdByStaffId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SavingAccountTxnScalarFieldEnum = {
  id: 'id',
  date: 'date',
  bankAccountId: 'bankAccountId',
  createdByStaffId: 'createdByStaffId',
  direction: 'direction',
  savingAccountName: 'savingAccountName',
  amount: 'amount',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.UnallocatedReceiptTxnScalarFieldEnum = {
  id: 'id',
  date: 'date',
  bankAccountId: 'bankAccountId',
  createdByStaffId: 'createdByStaffId',
  direction: 'direction',
  receiptName: 'receiptName',
  amount: 'amount',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.TallyEntryDateSettingScalarFieldEnum = {
  id: 'id',
  date: 'date',
  updatedAt: 'updatedAt'
};

exports.Prisma.SsoTicketUseScalarFieldEnum = {
  jti: 'jti',
  usedAt: 'usedAt'
};

exports.Prisma.SortOrder = {
  asc: 'asc',
  desc: 'desc'
};

exports.Prisma.NullableJsonNullValueInput = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull
};

exports.Prisma.QueryMode = {
  default: 'default',
  insensitive: 'insensitive'
};

exports.Prisma.NullsOrder = {
  first: 'first',
  last: 'last'
};

exports.Prisma.JsonNullValueFilter = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull,
  AnyNull: Prisma.AnyNull
};
exports.GstMethod = exports.$Enums.GstMethod = {
  RCM: 'RCM',
  FCM: 'FCM'
};

exports.CustomerCategory = exports.$Enums.CustomerCategory = {
  SUPPLIER: 'SUPPLIER',
  INDUSTRY: 'INDUSTRY',
  TRADER: 'TRADER'
};

exports.TcsCalculationBasis = exports.$Enums.TcsCalculationBasis = {
  BASIC_PLUS_GST: 'BASIC_PLUS_GST',
  BASIC_PRICE: 'BASIC_PRICE',
  NOT_APPLICABLE: 'NOT_APPLICABLE'
};

exports.CollectionThrough = exports.$Enums.CollectionThrough = {
  CALL: 'CALL',
  SMS: 'SMS'
};

exports.SalesSmsType = exports.$Enums.SalesSmsType = {
  DELIVERED: 'DELIVERED',
  EX_PORT: 'EX_PORT',
  REQUIREMENT: 'REQUIREMENT'
};

exports.VegPaymentBasis = exports.$Enums.VegPaymentBasis = {
  PER_MT: 'PER_MT',
  PER_LORRY: 'PER_LORRY'
};

exports.OrderType = exports.$Enums.OrderType = {
  REGULAR: 'REGULAR',
  OPEN: 'OPEN'
};

exports.DispatchTerms = exports.$Enums.DispatchTerms = {
  FOR: 'FOR',
  EX_PORT: 'EX_PORT'
};

exports.OrderStatus = exports.$Enums.OrderStatus = {
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED'
};

exports.DoCalculationAsPer = exports.$Enums.DoCalculationAsPer = {
  BASIC_MINUS_HANDLING: 'BASIC_MINUS_HANDLING',
  BASIC_PRICE: 'BASIC_PRICE',
  FINAL_PRICE: 'FINAL_PRICE'
};

exports.PurchaseOrderStatus = exports.$Enums.PurchaseOrderStatus = {
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED'
};

exports.ReceiptStatus = exports.$Enums.ReceiptStatus = {
  PENDING: 'PENDING',
  RECEIVED: 'RECEIVED'
};

exports.CorrectionTransactionType = exports.$Enums.CorrectionTransactionType = {
  PURCHASE_ORDER: 'PURCHASE_ORDER',
  SALE_ORDER: 'SALE_ORDER',
  DISPATCH: 'DISPATCH'
};

exports.CorrectionStatus = exports.$Enums.CorrectionStatus = {
  PENDING: 'PENDING',
  DONE: 'DONE'
};

exports.PaymentDirection = exports.$Enums.PaymentDirection = {
  RECEIVED: 'RECEIVED',
  SENT: 'SENT'
};

exports.DoStatus = exports.$Enums.DoStatus = {
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED'
};

exports.DiscountStatus = exports.$Enums.DiscountStatus = {
  RECEIVED: 'RECEIVED',
  PAID: 'PAID'
};

exports.CoalOrigin = exports.$Enums.CoalOrigin = {
  DOMESTIC: 'DOMESTIC',
  IMPORTED: 'IMPORTED'
};

exports.BillStatus = exports.$Enums.BillStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
};

exports.Prisma.ModelName = {
  Staff: 'Staff',
  EditPass: 'EditPass',
  LoginSession: 'LoginSession',
  Transporter: 'Transporter',
  TransporterGstMethodHistory: 'TransporterGstMethodHistory',
  OriginOption: 'OriginOption',
  QualityOption: 'QualityOption',
  PortOption: 'PortOption',
  SaleExecutiveOption: 'SaleExecutiveOption',
  SaleExecutiveCommissionRate: 'SaleExecutiveCommissionRate',
  CityOption: 'CityOption',
  StateOption: 'StateOption',
  SectorOption: 'SectorOption',
  DealingCompanyOption: 'DealingCompanyOption',
  IndirectExpenseOption: 'IndirectExpenseOption',
  GovernmentTaxOption: 'GovernmentTaxOption',
  DocumentOption: 'DocumentOption',
  DocumentEntry: 'DocumentEntry',
  MemberDocument: 'MemberDocument',
  OwnerOption: 'OwnerOption',
  QualityClass: 'QualityClass',
  Customer: 'Customer',
  CustomerTcsBasisHistory: 'CustomerTcsBasisHistory',
  Veg: 'Veg',
  Vessel: 'Vessel',
  Order: 'Order',
  PurchaseOrder: 'PurchaseOrder',
  Dispatch: 'Dispatch',
  DispatchCorrection: 'DispatchCorrection',
  Payment: 'Payment',
  Discount: 'Discount',
  SalesCommissionPayment: 'SalesCommissionPayment',
  VegPayment: 'VegPayment',
  VegDiscount: 'VegDiscount',
  Bill: 'Bill',
  BillFile: 'BillFile',
  InvestmentCompany: 'InvestmentCompany',
  InvestmentOpenDue: 'InvestmentOpenDue',
  InvestmentPeriod: 'InvestmentPeriod',
  InvestmentPeriodValue: 'InvestmentPeriodValue',
  BankAccountTypeOption: 'BankAccountTypeOption',
  BankAccount: 'BankAccount',
  BankTransfer: 'BankTransfer',
  BookExpense: 'BookExpense',
  TaxExpense: 'TaxExpense',
  SavingAccountTxn: 'SavingAccountTxn',
  UnallocatedReceiptTxn: 'UnallocatedReceiptTxn',
  TallyEntryDateSetting: 'TallyEntryDateSetting',
  SsoTicketUse: 'SsoTicketUse'
};

/**
 * This is a stub Prisma Client that will error at runtime if called.
 */
class PrismaClient {
  constructor() {
    return new Proxy(this, {
      get(target, prop) {
        let message
        const runtime = getRuntime()
        if (runtime.isEdge) {
          message = `PrismaClient is not configured to run in ${runtime.prettyName}. In order to run Prisma Client on edge runtime, either:
- Use Prisma Accelerate: https://pris.ly/d/accelerate
- Use Driver Adapters: https://pris.ly/d/driver-adapters
`;
        } else {
          message = 'PrismaClient is unable to run in this browser environment, or has been bundled for the browser (running in `' + runtime.prettyName + '`).'
        }
        
        message += `
If this is unexpected, please open an issue: https://pris.ly/prisma-prisma-bug-report`

        throw new Error(message)
      }
    })
  }
}

exports.PrismaClient = PrismaClient

Object.assign(exports, Prisma)
