"""Publish the collector's atomic snapshots to the atlas over one SFTP connection."""
from contextlib import contextmanager
import io
import json
import os
from pathlib import Path, PurePosixPath
import sys
import time

import paramiko


@contextmanager
def live_directory():
    config = os.environ
    root = PurePosixPath(config["DEPLOY_DOCUMENT_ROOT"])
    if config["DEPLOY_PROTOCOL"].lower() != "sftp" or not root.is_absolute() or root.name != "nederland-civ":
        raise ValueError("Expected the SFTP document root for nederland-civ")

    with paramiko.SSHClient() as ssh:
        ssh.load_system_host_keys()
        ssh.connect(config["DEPLOY_HOST"], port=int(config["DEPLOY_PORT"]),
                    username=config["DEPLOY_USERNAME"], key_filename=os.path.expanduser(config["DEPLOY_SSH_KEY_PATH"]),
                    passphrase=config.get("DEPLOY_PASSWORD"), look_for_keys=False, allow_agent=False,
                    timeout=15, banner_timeout=15, auth_timeout=15)
        with ssh.open_sftp() as sftp:
            sftp.get_channel().settimeout(20)
            sftp.chdir(str(root))
            if "live" not in sftp.listdir():
                sftp.mkdir("live")
            sftp.chdir("live")
            yield sftp


def upload_snapshot(sftp, names, name, data):
    current = name + ".json"
    previous = name + "-previous.json"
    staged = "." + name + ".upload"
    sftp.putfo(io.BytesIO(data), staged, file_size=len(data))
    # This host only supports renaming to an unused filename.
    if current in names:
        if previous in names:
            sftp.remove(previous)
        sftp.rename(current, previous)
        names.add(previous)
    sftp.rename(staged, current)
    names.add(current)


def publish(source):
    with live_directory() as sftp:
        names = set(sftp.listdir())
        if source.name == "wind.json":
            upload_snapshot(sftp, names, "wind", source.read_bytes())
            return
        last_stamp = None
        while True:
            data = source.read_bytes()
            stamp = json.loads(data)["asOf"]
            if stamp != last_stamp and -5 <= time.time() - stamp < 120:
                upload_snapshot(sftp, names, "trains", data)
                last_stamp = stamp
            time.sleep(5)


if __name__ == "__main__":
    publish(Path(sys.argv[1]))
