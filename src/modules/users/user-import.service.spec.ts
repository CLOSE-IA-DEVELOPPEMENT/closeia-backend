import { UserImportService } from './user-import.service';

describe('UserImportService', () => {
  const parse = (text: string) => {
    const buffer = Buffer.from(text);
    return new UserImportService().parseFile({
      buffer,
      size: buffer.length,
      originalname: 'eleves.csv',
    } as Express.Multer.File);
  };

  it('lit la classe et la section des élèves', async () => {
    const rows = await parse(
      'email;prénom;nom;rôle;classe;section\n' +
        'a@x.cm;A;Un;STUDENT;3e A;Francophone\n' +
        'b@x.cm;B;Deux;STUDENT;Form 4;en\n' +
        'c@x.cm;C;Trois;STAFF;;\n',
    );
    expect(rows.map((r) => [r.className, r.languageSection])).toEqual([
      ['3e A', 'FRANCOPHONE'],
      ['Form 4', 'ANGLOPHONE'],
      [undefined, undefined],
    ]);
  });

  it('accepte encore les anciens fichiers sans ces colonnes', async () => {
    const [row] = await parse('email,firstName,lastName,roleCode,password\na@x.cm,A,Un,STAFF,\n');
    expect(row.className).toBeUndefined();
    expect(row.roleCode).toBe('STAFF');
  });
});
