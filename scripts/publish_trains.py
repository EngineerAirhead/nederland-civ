"""Publish the collector's atomic snapshots to the atlas over one SFTP connection."""
import io
import json
import os
from pathlib import Path, PurePosixPath
import sys
import time

import paramiko


def publish(source):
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
            names = set(sftp.listdir())
            last_stamp = None
            while True:
                data = source.read_bytes()
                stamp = json.loads(data)["asOf"]
                if stamp != last_stamp and -5 <= time.time() - stamp < 120:
                    sftp.putfo(io.BytesIO(data), ".trains.upload", file_size=len(data))
                    # This host only supports renaming to an unused filename.
                    # Keep one complete public snapshot throughout the rotation.
                    if "trains.json" in names:
                        if "trains-previous.json" in names:
                            sftp.remove("trains-previous.json")
                        sftp.rename("trains.json", "trains-previous.json")
                        names.add("trains-previous.json")
                    sftp.rename(".trains.upload", "trains.json")
                    names.add("trains.json")
                    last_stamp = stamp
                time.sleep(5)


if __name__ == "__main__":
    publish(Path(sys.argv[1]))
