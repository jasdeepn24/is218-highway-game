"""Run with game-app on PYTHONPATH. Open /register on the printed loopback URL."""
from pathlib import Path
from tempfile import TemporaryDirectory

from flask import send_file
from highway import create_app

with TemporaryDirectory() as directory:
    app = create_app({'DATABASE': directory + '/keyboard.db', 'SECRET_KEY': 'test-only'})

    @app.get('/test-driver.js')
    def script():
        return send_file(Path(__file__).with_name('keyboard-journey.js').resolve())

    @app.after_request
    def instrument(response):
        if response.mimetype == 'text/html':
            response.set_data(response.get_data().replace(
                b'<head>', b'<head><script src="/test-driver.js"></script>'))
        return response

    app.run(host='127.0.0.1', port=5197)
