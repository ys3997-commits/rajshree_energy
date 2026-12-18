import { listPortOptions } from "@/lib/actions/ports";
import {
  listCityOptions,
  listDealingCompanyOptions,
  listDocumentGroups,
  listGovernmentTaxOptions,
  listIndirectExpenseOptions,
  listOwnerOptions,
  listSaleExecutiveOptions,
  listSectorOptions,
} from "@/lib/actions/option-lists";
import type { DocumentGroup } from "@/app/(dashboard)/documents/documentEntities";
import {
  listOriginOptions,
  listQualityOptions,
} from "@/lib/actions/qualities";
import { listEditPasses, type EditPassRow } from "@/lib/actions/editPasses";
import { listStaff } from "@/lib/actions/staff";
import type { CategoryId } from "./optionsCategories";

const emptyOptionsData = () => ({
  origins: [] as { id: string; name: string }[],
  qualities: [] as { id: string; name: string }[],
  ports: [] as { id: string; name: string; state: string }[],
  saleExecutives: [] as { id: string; name: string }[],
  cities: [] as { id: string; name: string; state: string }[],
  sectors: [] as { id: string; name: string }[],
  people: [] as {
    id: string;
    name: string;
    role: string | null;
    hasLogin: boolean;
    pageKeys: string[];
    collectionSalesExecs: string[];
    salesEngineSalesExecs: string[];
    saleOrderSalesExecs: string[];
    purchaseOrderSalesExecs: string[];
    ageingReportSalesExecs: string[];
    customerLedgerSalesExecs: string[];
  }[],
  owners: [] as { id: string; name: string }[],
  dealingCompanies: [] as { id: string; name: string }[],
  indirectExpenses: [] as { id: string; name: string }[],
  governmentTaxes: [] as { id: string; name: string }[],
  documentGroups: [] as DocumentGroup[],
  editPasses: [] as EditPassRow[],
});

export async function loadOptionsData(categoryId: CategoryId) {
  const data = emptyOptionsData();

  switch (categoryId) {
    case "origins":
      data.origins = await listOriginOptions();
      break;
    case "qualities":
      data.qualities = await listQualityOptions();
      break;
    case "ports":
      data.ports = await listPortOptions();
      break;
    case "saleExecutives": {
      const saleExecutives = await listSaleExecutiveOptions();
      data.saleExecutives = saleExecutives.map((row) => ({
        id: row.id,
        name: row.name,
      }));
      break;
    }
    case "cities":
      data.cities = await listCityOptions();
      break;
    case "sectors":
      data.sectors = await listSectorOptions();
      break;
    case "people": {
      const [people, saleExecutives, documentGroups] = await Promise.all([
        listStaff(),
        listSaleExecutiveOptions(),
        listDocumentGroups(),
      ]);
      data.people = people.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        hasLogin: row.hasLogin,
        pageKeys: row.pageKeys,
        collectionSalesExecs: row.collectionSalesExecs,
        salesEngineSalesExecs: row.salesEngineSalesExecs,
        saleOrderSalesExecs: row.saleOrderSalesExecs,
        purchaseOrderSalesExecs: row.purchaseOrderSalesExecs,
        ageingReportSalesExecs: row.ageingReportSalesExecs,
        customerLedgerSalesExecs: row.customerLedgerSalesExecs,
      }));
      data.saleExecutives = saleExecutives.map((row) => ({
        id: row.id,
        name: row.name,
      }));
      data.documentGroups = documentGroups;
      data.editPasses = await listEditPasses();
      break;
    }
    case "owners":
      data.owners = await listOwnerOptions();
      break;
    case "dealingCompanies":
      data.dealingCompanies = await listDealingCompanyOptions();
      break;
    case "indirectExpenses":
      data.indirectExpenses = await listIndirectExpenseOptions();
      break;
    case "governmentTaxes":
      data.governmentTaxes = await listGovernmentTaxOptions();
      break;
  }

  return data;
}
