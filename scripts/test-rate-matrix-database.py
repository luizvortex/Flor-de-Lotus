"""Local PostgreSQL only. Synthetic fixtures roll back; never connects to production."""
import ast,subprocess,uuid
from pathlib import Path
root=Path(__file__).resolve().parents[1]
container='lotus-bulk-qa';database='bulk_test_'+uuid.uuid4().hex
prefix=['docker','--host=unix:///var/run/docker.sock','exec']
def command(args,source=None):
 result=subprocess.run(args,input=source,text=True,capture_output=True)
 if result.returncode:raise RuntimeError(result.stderr)
 return result.stdout
module=ast.parse((root/'scripts/test-romance-database.py').read_text())
files=next(ast.literal_eval(node.value) for node in module.body if isinstance(node,ast.Assign) and any(isinstance(target,ast.Name) and target.id=='files' for target in node.targets))
command(prefix+[container,'createdb','-U','postgres',database])
try:
 for name in files:
  command(prefix[:3]+['-i',container,'psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],(root/name).read_text())
 migration=next((root/'supabase/migrations').glob('*_bulk_booking_cancellation.sql'))
 # Public wrapper and the migration use the same existing authenticated entry point.
 command(prefix[:3]+['-i',container,'psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],(root/'database/bulk-bookings.sql').read_text())
 command(prefix[:3]+['-i',container,'psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],migration.read_text())
 command(prefix[:3]+['-i',container,'psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],(root/'database/seasonal-rate-matrix.sql').read_text())
 for name in ['database/test-seasonal-rate-matrix.sql','database/test-category-bookings.sql']:
  command(prefix[:3]+['-i',container,'psql','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],'begin;\n'+(root/name).read_text()+'\nrollback;')
 print('PASS: atomic rate matrices, nightly boundaries, overlap/stale rollback, base fallback, authorization and booking quote preservation.')
finally:
 command(prefix+[container,'dropdb','-U','postgres','--force',database])
