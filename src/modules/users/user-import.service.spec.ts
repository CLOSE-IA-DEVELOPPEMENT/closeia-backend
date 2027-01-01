import { UserImportService } from './user-import.service';

describe('UserImportService', () => {
  const parse = (text: string) => {
    const buffer = Buffer.from(text);
    return new UserImportService().parseFile({
      buffer,
      size: buffer.length,
      originalname: 'etudiants.csv',
    } as Express.Multer.File);
  };

  it('lit le matricule, la classe et la section des étudiants', async () => {
    const rows = await parse(
      'email;prénom;nom;rôle;matricule;classe;section\n' +
        'a@x.cm;A;Un;STUDENT;24g001;3e A;Francophone\n' +
        'b@x.cm;B;Deux;STUDENT;24G002;Form 4;en\n' +
        'c@x.cm;C;Trois;STAFF;;;\n',
    );
    expect(rows.map((r) => [r.matricule, r.className, r.languageSection])).toEqual([
      ['24G001', '3e A', 'FRANCOPHONE'],
      ['24G002', 'Form 4', 'ANGLOPHONE'],
      [undefined, undefined, undefined],
    ]);
  });

  it('accepte encore les anciens fichiers sans ces colonnes', async () => {
    const [row] = await parse('email,firstName,lastName,roleCode,password\na@x.cm,A,Un,STAFF,\n');
    expect(row.className).toBeUndefined();
    expect(row.roleCode).toBe('STAFF');
  });
});
