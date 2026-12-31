# Provider profiles

A provider profile tells Folio how to read one bank's CSV export: how to recognise the file and which column holds what. Each JSON file in this folder is one built-in profile, and Folio picks up every file here when it is built, so adding a provider is adding a file; no code changes. A file that fails validation stops the build's tests with the file name and the fields at fault. Add an invented sample export named `<id>.csv` to [`tests/fixtures/csv/providers/`](../../../../../../../tests/fixtures/csv/providers/) too: the tests check every profile has one and that it is recognised as that provider only. A profile a person makes in the app has the same fields, and an id that starts with `own-`, which no file here may use.

The schema that checks every profile is `providerProfileSchema` in [`provider-profile.ts`](../provider-profile.ts). If this page and the schema disagree, the schema is right.

When a file has something useful that no field below covers, such as a merchant's city, don't join it into the description. Consider a new field on the transaction, which every bank's profile can then use and rules can match. That does need code: `Transaction`, the profile's `columns` and a rule condition; `merchantCategory` shows each place.

## Template

Copy this, then change each value. Remove the optional fields you don't need.

```json
{
  "version": 1,
  "id": "my-bank",
  "name": "My Bank",
  "layout": {
    "kind": "header",
    "headers": ["Date", "Description", "Amount", "Balance", "Currency", "Category", "Status"],
    "firstLineMarker": "Account activity"
  },
  "columns": {
    "date": { "column": "Date", "format": "YYYY-MM-DD" },
    "description": ["Description"],
    "amount": { "kind": "signed", "column": "Amount", "moneyOut": "negative" },
    "balance": "Balance",
    "currency": "Currency",
    "merchantCategory": "Category"
  },
  "pending": { "column": "Status", "values": ["Pending"] }
}
```

## Fields

| Field     | Required | Meaning                                                                                                                                                                                          |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version` | Yes      | The profile format version. Always `1` for now.                                                                                                                                                  |
| `id`      | Yes      | A short, unique name, such as `rbc`. An account's provider setting refers to it, so don't change it once accounts use it.                                                                        |
| `name`    | Yes      | The name shown to people.                                                                                                                                                                        |
| `layout`  | Yes      | How the file names its columns. See [Layout](#layout).                                                                                                                                           |
| `columns` | Yes      | Which column holds what. See [Columns](#columns). Every column named here must be one the layout names.                                                                                          |
| `pending` | No       | How to spot a pending row, which imports marked as pending until a later file has it posted: the `column` to look in and the `values` that mean pending. Matching ignores case and extra spaces. |

### Layout

Column names are matched ignoring case and extra spaces everywhere in a profile.

**`"kind": "header"`**: the file has a header row.

- `headers`: the header names the file must have. Extra columns in the file are fine. A file matches better when they appear in this order.
- `firstLineMarker` (optional): text that must appear in a line above the header, for exports that start with a title or summary lines.

**`"kind": "noHeader"`**: the file has no header row, so the profile names its columns.

- `columns`: a name for every column, left to right. The file must have exactly this many columns, and its first rows' dates must read, or the profile does not match.

### Columns

| Field              | Required | Meaning                                                                                                                                                                           |
| ------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`             | Yes      | Either one column and its format, `{ "column": "Date", "format": "MM/DD/YYYY" }`, or a column each for the parts, `{ "year": "Year", "month": "Month", "day": "Day" }`.           |
| `description`      | Yes      | A list of one or more columns. Their non-empty values are joined with a space.                                                                                                    |
| `amount`           | Yes      | Either `{ "kind": "signed", "column": "Amount", "moneyOut": "negative" }`, or `{ "kind": "debitCredit", "debit": "Withdrawals", "credit": "Deposits" }`. See [Amounts](#amounts). |
| `balance`          | No       | The column with the running balance after each row.                                                                                                                               |
| `currency`         | No       | The column with each row's currency code.                                                                                                                                         |
| `merchantCategory` | No       | The column with the category or code the bank gives the merchant. Rules can match it.                                                                                             |

### Date formats

`YYYY-MM-DD`, `YYYY/MM/DD`, `YYYYMMDD`, `MM/DD/YYYY`, `DD/MM/YYYY`, `MM-DD-YYYY` and `DD-MM-YYYY`. The year must have four digits; the month and day may have one digit or two (`1/5/2026` reads as `MM/DD/YYYY`). Check a date past the 12th of the month to tell month-first from day-first.

### Amounts

An amount cell may have a `$`, thousands commas (`1,234.50`), a leading `-` or `+`, or brackets for a negative (`(12.50)`). More than two decimals rejects the whole file rather than rounding.

- `signed`: one column. `moneyOut` says which sign means money leaving the account: `negative` when a purchase is `-12.50`, `positive` when a purchase is `12.50` (common on credit cards).
- `debitCredit`: two columns, money out and money in. One is usually empty. The signs written in them are ignored, since the column says the direction.

## How a file is matched

Folio scores every profile against the file. A header profile scores a point for each header, and one more each when they are in order, the first five dates read in its format, and the marker is found. A profile with no header matches only a file with no lines above the data, exactly its column count and readable dates, and scores a point per column plus one. The best score wins only when it beats the next by at least one point. Otherwise the person picks the columns themselves.
